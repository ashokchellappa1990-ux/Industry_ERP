import { authorizationService } from '../../../core/authorization/authorization.service';
import type { ActionCode } from '../../../core/authorization/permission.types';
import { withTransaction } from '../../../core/database/transaction/transaction-manager';
import { isUniqueViolation } from '../../../core/database/pg-error.util';
import { ConflictError, ForbiddenError, NotFoundError, ValidationError } from '../../../core/exceptions/app-error';
import { gateEntryService } from '../../gate-entry/gate-entry.container';
import type { EntryType } from '../../gate-entry/models/gate-entry.model';
import type { PlatformSettingsService } from '../../platform/services/platform-settings.service';
import { refNumberSettingService } from '../../ref-number-setting/ref-number-setting.container';
import type {
  FirstWeighment,
  FirstWeighmentCompletedListResult,
  FirstWeighmentDetail,
  FirstWeighmentEligibleListResult,
  FirstWeighmentListQuery,
  FirstWeighmentSummaryCounts,
} from '../models/first-weighment.model';
import { PostgresFirstWeighmentRepository } from '../repositories/implementations/postgres-first-weighment.repository';
import type { FirstWeighmentRepository, GateEntryScopeCheck } from '../repositories/interfaces/first-weighment.repository';
import type { CreateFirstWeighmentInput, UpdateFirstWeighmentInput } from '../types/first-weighment.types';

const ONE_PER_GATE_ENTRY_MESSAGE = 'A first weighment has already been recorded for this gate entry';
const DEFAULT_WEIGHMENT_PREFIX = 'FWT';
const WEIGHMENT_TRANSACTION_CODE = 'FIRST_WEIGHMENT';
const WEIGHMENT_TRANSACTION_NAME = 'First Weighment';
const MASTER_TYPES = {
  WEIGHBRIDGE: 'WEIGHBRIDGE',
};

export class FirstWeighmentService {
  constructor(
    private readonly firstWeighmentRepository: FirstWeighmentRepository,
    private readonly platformSettingsService: PlatformSettingsService,
  ) {}

  async listEligibleGateEntries(userId: string, query: FirstWeighmentListQuery): Promise<FirstWeighmentEligibleListResult> {
    await this.requireAnyViewPermission(userId);
    return this.firstWeighmentRepository.listEligibleGateEntries(userId, query);
  }

  async listCompleted(userId: string, query: FirstWeighmentListQuery): Promise<FirstWeighmentCompletedListResult> {
    await this.requireAnyViewPermission(userId);
    return this.firstWeighmentRepository.listCompleted(userId, query);
  }

  async getSummaryCounts(userId: string, entryType?: EntryType): Promise<FirstWeighmentSummaryCounts> {
    await this.requireAnyViewPermission(userId);
    return this.firstWeighmentRepository.summaryCounts(userId, entryType);
  }

  async createFirstWeighment(userId: string, input: CreateFirstWeighmentInput): Promise<FirstWeighment> {
    const gateEntry = await this.requireAccessibleGateEntry(input.gateEntryId, userId);
    await this.requirePermission(userId, gateEntry.organizationId, 'CREATE');

    if (gateEntry.gateEntryStatus === 'EXITED') {
      throw new ValidationError([{ field: 'gateEntryId', message: 'This vehicle has already exited and cannot be weighed' }]);
    }

    const existing = await this.firstWeighmentRepository.findExistingByGateEntryId(input.gateEntryId);
    if (existing) {
      throw new ConflictError(ONE_PER_GATE_ENTRY_MESSAGE, [{ field: 'gateEntryId', message: ONE_PER_GATE_ENTRY_MESSAGE }]);
    }

    this.requireWeightForEntryType(gateEntry.entryType, input);
    await this.validateReferencedMasters(input, gateEntry);

    try {
      await withTransaction(async (db) => {
        const txRepository = new PostgresFirstWeighmentRepository(db);

        const weighmentNo = await refNumberSettingService.getNextReferenceNumber(
          db,
          gateEntry.organizationId,
          userId,
          WEIGHMENT_TRANSACTION_CODE,
          WEIGHMENT_TRANSACTION_NAME,
          DEFAULT_WEIGHMENT_PREFIX,
        );

        const firstWeighmentId = await txRepository.insert(
          {
            organizationId: gateEntry.organizationId,
            branchId: gateEntry.branchId,
            gateEntryId: input.gateEntryId,
            weighmentNo,
            weighbridgeId: input.weighbridgeId ?? null,
            tareWeight: input.tareWeight ?? null,
            grossWeight: input.grossWeight ?? null,
            operator: input.operator ?? null,
            supplierSlipNetWeight: input.supplierSlipNetWeight ?? null,
            weightSlipRefNumber: input.weightSlipRefNumber ?? null,
            inventoryMovementStorageLocationId: input.inventoryMovementStorageLocationId ?? null,
            itemId: input.itemId ?? null,
            remarks: input.remarks ?? null,
          },
          userId,
        );
        await txRepository.insertAuditLog(firstWeighmentId, 'CREATED', userId, input.remarks ?? null);
      });

      // Auto-advance the gate entry's lifecycle once the vehicle has been weighed in. This is a
      // near-atomic, two-step call into the Gate Entry module's own service (not its repository -
      // AGENTS.md rule 5) rather than a single transaction, since transitionStatus opens its own
      // internal transaction.
      if (gateEntry.gateEntryStatus === 'WAITING') {
        await gateEntryService.transitionStatus(input.gateEntryId, userId, 'move-inside');
      }

      const created = await this.firstWeighmentRepository.findExistingByGateEntryId(input.gateEntryId);
      if (!created) {
        throw new Error('First weighment was created but could not be re-read immediately afterwards');
      }
      return created;
    } catch (error) {
      this.rethrowAsConflict(error);
      throw error;
    }
  }

  async getDetail(userId: string, id: string): Promise<FirstWeighmentDetail> {
    const detail = await this.firstWeighmentRepository.findDetailByIdForUser(id, userId);
    if (!detail) {
      throw new NotFoundError('First weighment not found or not accessible');
    }
    await this.requirePermission(userId, detail.organizationId, 'VIEW');
    return detail;
  }

  async updateFirstWeighment(userId: string, id: string, input: UpdateFirstWeighmentInput): Promise<FirstWeighmentDetail> {
    const existing = await this.firstWeighmentRepository.findDetailByIdForUser(id, userId);
    if (!existing) {
      throw new NotFoundError('First weighment not found or not accessible');
    }
    await this.requirePermission(userId, existing.organizationId, 'EDIT');

    this.requireWeightForEntryType(existing.entryType, input);
    await this.validateReferencedMasters(input, existing);

    await withTransaction(async (db) => {
      const txRepository = new PostgresFirstWeighmentRepository(db);
      await txRepository.update(id, input, userId);
      await txRepository.insertAuditLog(id, 'UPDATED', userId, input.remarks ?? null);
    });

    const updated = await this.firstWeighmentRepository.findDetailByIdForUser(id, userId);
    if (!updated) {
      throw new Error('First weighment was updated but could not be re-read immediately afterwards');
    }
    return updated;
  }

  private requireWeightForEntryType(
    entryType: EntryType,
    input: { tareWeight?: number; grossWeight?: number; supplierSlipNetWeight?: number },
  ): void {
    if (entryType === 'DISPATCH') {
      if (input.tareWeight === undefined) {
        throw new ValidationError([{ field: 'tareWeight', message: 'Tare weight (empty vehicle) is required before loading for a dispatch gate entry' }]);
      }
    } else {
      if (input.grossWeight === undefined) {
        throw new ValidationError([{ field: 'grossWeight', message: 'Gross weight (loaded vehicle) is required before unloading for a raw material gate entry' }]);
      }
      if (input.supplierSlipNetWeight === undefined) {
        throw new ValidationError([
          { field: 'supplierSlipNetWeight', message: "The supplier's weighment slip net weight is required for a raw material gate entry" },
        ]);
      }
    }
    if (input.tareWeight !== undefined && input.grossWeight !== undefined && input.tareWeight > input.grossWeight) {
      throw new ValidationError([{ field: 'tareWeight', message: 'Tare weight cannot exceed gross weight' }]);
    }
  }

  private async validateReferencedMasters(
    input: { itemId?: string; weighbridgeId?: string; inventoryMovementStorageLocationId?: string },
    scope: { organizationId: string; branchId: string },
  ): Promise<void> {
    if (input.itemId) {
      const item = await this.firstWeighmentRepository.findItemScopeCheckById(input.itemId);
      if (!item || item.organizationId !== scope.organizationId) {
        throw new ValidationError([{ field: 'itemId', message: 'Selected item does not belong to the gate entry\'s organization' }]);
      }
      if (item.status !== 'active') {
        throw new ValidationError([{ field: 'itemId', message: 'Selected item is inactive' }]);
      }
    }

    if (input.weighbridgeId) {
      await this.platformSettingsService.requireMasterById(input.weighbridgeId, MASTER_TYPES.WEIGHBRIDGE, 'weighbridgeId');
    }

    if (input.inventoryMovementStorageLocationId) {
      const storageLocation = await this.firstWeighmentRepository.findStorageLocationScopeCheckById(input.inventoryMovementStorageLocationId);
      if (!storageLocation || storageLocation.branchId !== scope.branchId) {
        throw new ValidationError([
          { field: 'inventoryMovementStorageLocationId', message: 'Selected storage location does not belong to the gate entry\'s branch' },
        ]);
      }
      if (storageLocation.status !== 'active') {
        throw new ValidationError([{ field: 'inventoryMovementStorageLocationId', message: 'Selected storage location is inactive' }]);
      }
    }
  }

  private async requirePermission(userId: string, organizationId: string, action: ActionCode): Promise<void> {
    if (!(await authorizationService.hasPermission(userId, organizationId, 'FIRST_WEIGHMENT', action))) {
      throw new ForbiddenError();
    }
  }

  private async requireAnyViewPermission(userId: string): Promise<void> {
    if (!(await authorizationService.hasAnyPermission(userId, 'FIRST_WEIGHMENT', 'VIEW'))) {
      throw new ForbiddenError();
    }
  }

  private async requireAccessibleGateEntry(gateEntryId: string, userId: string): Promise<GateEntryScopeCheck> {
    const gateEntry = await this.firstWeighmentRepository.findAccessibleGateEntryForUser(gateEntryId, userId);
    if (!gateEntry) {
      throw new NotFoundError('Gate entry not found or not accessible');
    }
    return gateEntry;
  }

  private rethrowAsConflict(error: unknown): void {
    if (!isUniqueViolation(error)) return;
    if (error.constraint === 'uq_first_weighments_gate_entry') {
      throw new ConflictError(ONE_PER_GATE_ENTRY_MESSAGE, [{ field: 'gateEntryId', message: ONE_PER_GATE_ENTRY_MESSAGE }]);
    }
  }
}
