import { authorizationService } from '../../../core/authorization/authorization.service';
import type { ActionCode } from '../../../core/authorization/permission.types';
import { withTransaction } from '../../../core/database/transaction/transaction-manager';
import { isUniqueViolation } from '../../../core/database/pg-error.util';
import { ConflictError, ForbiddenError, NotFoundError, ValidationError } from '../../../core/exceptions/app-error';
import type { EntryType } from '../../gate-entry/models/gate-entry.model';
import type { PlatformSettingsService } from '../../platform/services/platform-settings.service';
import { refNumberSettingService } from '../../ref-number-setting/ref-number-setting.container';
import type {
  SecondWeighment,
  SecondWeighmentCompletedListResult,
  SecondWeighmentDetail,
  SecondWeighmentEligibleListResult,
  SecondWeighmentListQuery,
  SecondWeighmentSummaryCounts,
} from '../models/second-weighment.model';
import { PostgresSecondWeighmentRepository } from '../repositories/implementations/postgres-second-weighment.repository';
import type { GateEntryScopeCheck, SecondWeighmentRepository } from '../repositories/interfaces/second-weighment.repository';
import type { CreateSecondWeighmentInput, UpdateSecondWeighmentInput } from '../types/second-weighment.types';

const ONE_PER_GATE_ENTRY_MESSAGE = 'A second weighment has already been recorded for this gate entry';
const FIRST_WEIGHMENT_REQUIRED_MESSAGE = 'The first weighment must be recorded for this gate entry before the second weighment can be captured';
const DEFAULT_WEIGHMENT_PREFIX = 'SWT';
const WEIGHMENT_TRANSACTION_CODE = 'SECOND_WEIGHMENT';
const WEIGHMENT_TRANSACTION_NAME = 'Second Weighment';
const MASTER_TYPES = {
  WEIGHBRIDGE: 'WEIGHBRIDGE',
};

function roundTo3(value: number): number {
  return Math.round(value * 1000) / 1000;
}

export class SecondWeighmentService {
  constructor(
    private readonly secondWeighmentRepository: SecondWeighmentRepository,
    private readonly platformSettingsService: PlatformSettingsService,
  ) {}

  async listEligibleGateEntries(userId: string, query: SecondWeighmentListQuery): Promise<SecondWeighmentEligibleListResult> {
    await this.requireAnyViewPermission(userId);
    return this.secondWeighmentRepository.listEligibleGateEntries(userId, query);
  }

  async listCompleted(userId: string, query: SecondWeighmentListQuery): Promise<SecondWeighmentCompletedListResult> {
    await this.requireAnyViewPermission(userId);
    return this.secondWeighmentRepository.listCompleted(userId, query);
  }

  async getSummaryCounts(userId: string, entryType?: EntryType): Promise<SecondWeighmentSummaryCounts> {
    await this.requireAnyViewPermission(userId);
    return this.secondWeighmentRepository.summaryCounts(userId, entryType);
  }

  async createSecondWeighment(userId: string, input: CreateSecondWeighmentInput): Promise<SecondWeighment> {
    const gateEntry = await this.requireAccessibleGateEntry(input.gateEntryId, userId);
    await this.requirePermission(userId, gateEntry.organizationId, 'CREATE');

    if (gateEntry.gateEntryStatus === 'EXITED') {
      throw new ValidationError([{ field: 'gateEntryId', message: 'This vehicle has already exited and cannot be weighed' }]);
    }

    const firstWeighment = await this.secondWeighmentRepository.findFirstWeighmentByGateEntryId(input.gateEntryId);
    if (!firstWeighment) {
      throw new ValidationError([{ field: 'gateEntryId', message: FIRST_WEIGHMENT_REQUIRED_MESSAGE }]);
    }

    const existing = await this.secondWeighmentRepository.findExistingByGateEntryId(input.gateEntryId);
    if (existing) {
      throw new ConflictError(ONE_PER_GATE_ENTRY_MESSAGE, [{ field: 'gateEntryId', message: ONE_PER_GATE_ENTRY_MESSAGE }]);
    }

    this.requireWeightForEntryType(gateEntry.entryType, input);

    const resolvedTare = input.tareWeight ?? firstWeighment.tareWeight ?? undefined;
    const resolvedGross = input.grossWeight ?? firstWeighment.grossWeight ?? undefined;
    if (resolvedTare === undefined || resolvedGross === undefined) {
      throw new ValidationError([
        { field: 'gateEntryId', message: 'Both tare and gross weight are needed to compute the net weight; one is still missing from the first weighment' },
      ]);
    }
    if (resolvedTare > resolvedGross) {
      throw new ValidationError([{ field: 'tareWeight', message: 'Tare weight cannot exceed gross weight' }]);
    }
    const netWeight = roundTo3(resolvedGross - resolvedTare);

    if (input.weighbridgeId) {
      await this.platformSettingsService.requireMasterById(input.weighbridgeId, MASTER_TYPES.WEIGHBRIDGE, 'weighbridgeId');
    }

    try {
      await withTransaction(async (db) => {
        const txRepository = new PostgresSecondWeighmentRepository(db);

        const weighmentNo = await refNumberSettingService.getNextReferenceNumber(
          db,
          gateEntry.organizationId,
          userId,
          WEIGHMENT_TRANSACTION_CODE,
          WEIGHMENT_TRANSACTION_NAME,
          DEFAULT_WEIGHMENT_PREFIX,
        );

        const secondWeighmentId = await txRepository.insert(
          {
            organizationId: gateEntry.organizationId,
            branchId: gateEntry.branchId,
            gateEntryId: input.gateEntryId,
            weighmentNo,
            weighbridgeId: input.weighbridgeId ?? null,
            tareWeight: input.tareWeight ?? null,
            grossWeight: input.grossWeight ?? null,
            netWeight,
            operator: input.operator ?? null,
            // No Dispatch Planning baseline exists yet to ever flag a tolerance breach
            // (AGENTS.md rule 8) - always false/NOT_REQUIRED today, ready for that milestone.
            toleranceExceeded: false,
            approvalStatus: 'NOT_REQUIRED',
            remarks: input.remarks ?? null,
          },
          userId,
        );
        await txRepository.insertAuditLog(secondWeighmentId, 'CREATED', userId, input.remarks ?? null);
      });

      const created = await this.secondWeighmentRepository.findExistingByGateEntryId(input.gateEntryId);
      if (!created) {
        throw new Error('Second weighment was created but could not be re-read immediately afterwards');
      }
      return created;
    } catch (error) {
      this.rethrowAsConflict(error);
      throw error;
    }
  }

  async getDetail(userId: string, id: string): Promise<SecondWeighmentDetail> {
    const detail = await this.secondWeighmentRepository.findDetailByIdForUser(id, userId);
    if (!detail) {
      throw new NotFoundError('Second weighment not found or not accessible');
    }
    await this.requirePermission(userId, detail.organizationId, 'VIEW');
    return detail;
  }

  async updateSecondWeighment(userId: string, id: string, input: UpdateSecondWeighmentInput): Promise<SecondWeighmentDetail> {
    const existing = await this.secondWeighmentRepository.findDetailByIdForUser(id, userId);
    if (!existing) {
      throw new NotFoundError('Second weighment not found or not accessible');
    }
    await this.requirePermission(userId, existing.organizationId, 'EDIT');

    this.requireWeightForEntryType(existing.entryType, input);

    const firstWeighment = await this.secondWeighmentRepository.findFirstWeighmentByGateEntryId(existing.gateEntryId);
    const resolvedTare = input.tareWeight ?? firstWeighment?.tareWeight ?? undefined;
    const resolvedGross = input.grossWeight ?? firstWeighment?.grossWeight ?? undefined;
    if (resolvedTare === undefined || resolvedGross === undefined) {
      throw new ValidationError([
        { field: 'gateEntryId', message: 'Both tare and gross weight are needed to compute the net weight; one is still missing from the first weighment' },
      ]);
    }
    if (resolvedTare > resolvedGross) {
      throw new ValidationError([{ field: 'tareWeight', message: 'Tare weight cannot exceed gross weight' }]);
    }
    const netWeight = roundTo3(resolvedGross - resolvedTare);

    if (input.weighbridgeId) {
      await this.platformSettingsService.requireMasterById(input.weighbridgeId, MASTER_TYPES.WEIGHBRIDGE, 'weighbridgeId');
    }

    await withTransaction(async (db) => {
      const txRepository = new PostgresSecondWeighmentRepository(db);
      await txRepository.update(id, input, netWeight, userId);
      await txRepository.insertAuditLog(id, 'UPDATED', userId, input.remarks ?? null);
    });

    const updated = await this.secondWeighmentRepository.findDetailByIdForUser(id, userId);
    if (!updated) {
      throw new Error('Second weighment was updated but could not be re-read immediately afterwards');
    }
    return updated;
  }

  private requireWeightForEntryType(entryType: EntryType, input: { tareWeight?: number; grossWeight?: number }): void {
    if (entryType === 'DISPATCH') {
      if (input.grossWeight === undefined) {
        throw new ValidationError([{ field: 'grossWeight', message: 'Gross weight (loaded vehicle) is required after loading for a dispatch gate entry' }]);
      }
    } else if (input.tareWeight === undefined) {
      throw new ValidationError([{ field: 'tareWeight', message: 'Tare weight (empty vehicle) is required after unloading for a raw material gate entry' }]);
    }
  }

  private async requirePermission(userId: string, organizationId: string, action: ActionCode): Promise<void> {
    if (!(await authorizationService.hasPermission(userId, organizationId, 'SECOND_WEIGHMENT', action))) {
      throw new ForbiddenError();
    }
  }

  private async requireAnyViewPermission(userId: string): Promise<void> {
    if (!(await authorizationService.hasAnyPermission(userId, 'SECOND_WEIGHMENT', 'VIEW'))) {
      throw new ForbiddenError();
    }
  }

  private async requireAccessibleGateEntry(gateEntryId: string, userId: string): Promise<GateEntryScopeCheck> {
    const gateEntry = await this.secondWeighmentRepository.findAccessibleGateEntryForUser(gateEntryId, userId);
    if (!gateEntry) {
      throw new NotFoundError('Gate entry not found or not accessible');
    }
    return gateEntry;
  }

  private rethrowAsConflict(error: unknown): void {
    if (!isUniqueViolation(error)) return;
    if (error.constraint === 'uq_second_weighments_gate_entry') {
      throw new ConflictError(ONE_PER_GATE_ENTRY_MESSAGE, [{ field: 'gateEntryId', message: ONE_PER_GATE_ENTRY_MESSAGE }]);
    }
  }
}
