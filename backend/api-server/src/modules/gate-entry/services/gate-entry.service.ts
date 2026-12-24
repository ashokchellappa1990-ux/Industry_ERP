import { withTransaction } from '../../../core/database/transaction/transaction-manager';
import { isUniqueViolation } from '../../../core/database/pg-error.util';
import { authorizationService } from '../../../core/authorization/authorization.service';
import type { ActionCode } from '../../../core/authorization/permission.types';
import { ConflictError, ForbiddenError, NotFoundError, ValidationError } from '../../../core/exceptions/app-error';
import { generalSettingsService } from '../../general-settings/general-settings.container';
import { platformSettingsService } from '../../platform/platform.container';
import { refNumberSettingService } from '../../ref-number-setting/ref-number-setting.container';
import {
  GATE_ENTRY_STATUS_TRANSITIONS,
  type EntryType,
  type GateEntryActionInput,
  type GateEntryListItem,
  type GateEntryListQuery,
  type GateEntryListResult,
  type GateEntryStatus,
  type GateEntrySummaryCounts,
} from '../models/gate-entry.model';
import { PostgresGateEntryRepository } from '../repositories/implementations/postgres-gate-entry.repository';
import type { GateEntryRepository } from '../repositories/interfaces/gate-entry.repository';
import type { CreateGateEntryInput, GateEntryEditDetail, GateEntryViewDetail, UpdateGateEntryInput } from '../types/gate-entry.types';

const GATE_ENTRY_NO_CONFLICT_MESSAGE = 'This gate entry number is already in use for this organization';
const DEFAULT_GATE_ENTRY_PREFIX = 'GATE';
const GATE_ENTRY_TRANSACTION_CODE = 'VEHICLE_GATE_ENTRY';
const GATE_ENTRY_TRANSACTION_NAME = 'Vehicle Gate Entry';

export class GateEntryService {
  constructor(private readonly gateEntryRepository: GateEntryRepository) {}

  async listGateEntries(userId: string, query: GateEntryListQuery): Promise<GateEntryListResult> {
    await this.requireAnyViewPermission(userId);
    return this.gateEntryRepository.list(userId, query);
  }

  async getSummaryCounts(userId: string, entryType?: EntryType): Promise<GateEntrySummaryCounts> {
    await this.requireAnyViewPermission(userId);
    return this.gateEntryRepository.summaryCounts(userId, entryType);
  }

  async createGateEntry(userId: string, input: CreateGateEntryInput): Promise<GateEntryListItem> {
    const organization = await this.requireAccessibleActiveOrganization(input.organizationId, userId, 'organizationId');
    await this.requirePermission(userId, organization.id, 'CREATE');

    await this.requireValidBranch(input.branchId, organization.id, 'branchId');
    await this.requireValidVehicle(input.vehicleId, organization.id, 'vehicleId');
    if (input.transportCompanyId) await this.requireValidTransportCompany(input.transportCompanyId, organization.id, 'transportCompanyId');
    if (input.vehicleTypeId) await platformSettingsService.requireMasterById(input.vehicleTypeId, 'VEHICLE_TYPE', 'vehicleTypeId');

    if (input.entryType === 'RAW_MATERIAL') {
      if (!input.supplierId) {
        throw new ValidationError([{ field: 'supplierId', message: 'Supplier is required for a raw material gate entry' }]);
      }
      await this.requireValidSupplier(input.supplierId, organization.id, 'supplierId');
    } else if (input.dispatchType === 'CUSTOMER_DISPATCH') {
      if (!input.customerId) {
        throw new ValidationError([{ field: 'customerId', message: 'Customer is required for a customer dispatch' }]);
      }
      await this.requireValidCustomer(input.customerId, organization.id, 'customerId');
    }

    const items = input.items ?? [];
    for (const item of items) {
      await this.requireValidItem(item.itemId, organization.id, 'items');
      if (item.uomId) await platformSettingsService.requireMasterById(item.uomId, 'UOM', 'items');
    }
    if (input.itemCategoryId) await this.requireValidItemCategory(input.itemCategoryId, organization.id, 'itemCategoryId');

    const currencyMasterId = await this.resolveCurrencyMasterId(organization.id, userId, input.currencyMasterId);
    const gateEntryStatus: GateEntryStatus = input.entryType === 'RAW_MATERIAL' ? 'INSIDE_FACTORY' : 'WAITING';

    try {
      const gateEntryId = await withTransaction(async (db) => {
        const txRepository = new PostgresGateEntryRepository(db);

        const gateEntryNo = input.gateEntryNo?.trim()
          ? input.gateEntryNo.trim()
          : await refNumberSettingService.getNextReferenceNumber(
              db,
              organization.id,
              userId,
              GATE_ENTRY_TRANSACTION_CODE,
              GATE_ENTRY_TRANSACTION_NAME,
              DEFAULT_GATE_ENTRY_PREFIX,
            );

        const id = await txRepository.insert(
          {
            organizationId: organization.id,
            branchId: input.branchId,
            entryType: input.entryType,
            gateEntryNo,
            entryDateTime: input.entryDateTime ?? null,
            securityOfficer: input.securityOfficer ?? null,
            vehicleId: input.vehicleId,
            vehicleTypeId: input.vehicleTypeId ?? null,
            transportCompanyId: input.transportCompanyId ?? null,
            transportMode: input.transportMode ?? null,
            trailerNumber: input.trailerNumber ?? null,
            containerNumber: input.containerNumber ?? null,
            dispatchType: input.dispatchType ?? null,
            customerId: input.customerId ?? null,
            deliveryAddress: input.deliveryAddress ?? null,
            supplierId: input.supplierId ?? null,
            itemCategoryId: input.itemCategoryId ?? null,
            driverName: input.driverName ?? null,
            driverMobile: input.driverMobile ?? null,
            driverLicenseNo: input.driverLicenseNo ?? null,
            helperName: input.helperName ?? null,
            helperMobile: input.helperMobile ?? null,
            vehicleCapacity: input.vehicleCapacity ?? null,
            expectedLoadWeight: input.expectedLoadWeight ?? null,
            sealNumber: input.sealNumber ?? null,
            gpsAvailable: input.gpsAvailable ?? false,
            purpose: input.purpose ?? null,
            expectedExitTime: input.expectedExitTime ?? null,
            loadingBay: input.loadingBay ?? null,
            remarks: input.remarks ?? null,
            currencyMasterId,
            gateEntryStatus,
            applicationType: 'WEB',
          },
          userId,
        );

        if (items.length > 0) {
          await txRepository.replaceItems(
            id,
            items.map((item) => ({ itemId: item.itemId, quantity: item.quantity ?? null, uomId: item.uomId ?? null })),
          );
        }

        await txRepository.insertAuditLog(id, 'CREATED', null, gateEntryStatus, userId, null);
        return id;
      });

      const created = await this.gateEntryRepository.findListItemById(gateEntryId, organization.id);
      if (!created) {
        throw new Error('Gate entry was created but could not be re-read immediately afterwards');
      }
      return created;
    } catch (error) {
      this.rethrowAsConflict(error);
      throw error;
    }
  }

  async updateGateEntry(gateEntryId: string, userId: string, input: UpdateGateEntryInput): Promise<GateEntryListItem> {
    const existing = await this.requireEditableGateEntry(gateEntryId, userId);

    const organization = await this.requireAccessibleActiveOrganization(input.organizationId, userId, 'organizationId');
    await this.requirePermission(userId, organization.id, 'EDIT');

    if (input.organizationId !== existing.organizationId) {
      throw new ValidationError([{ field: 'organizationId', message: 'The organization cannot be changed after creation' }]);
    }
    if (input.entryType !== existing.entryType) {
      throw new ValidationError([{ field: 'entryType', message: 'The entry type cannot be changed after creation' }]);
    }
    if (existing.gateEntryStatus === 'EXITED') {
      throw new ValidationError([{ field: 'gateEntryStatus', message: 'This gate entry has already exited and can no longer be edited' }]);
    }

    await this.requireValidBranch(input.branchId, organization.id, 'branchId');
    await this.requireValidVehicle(input.vehicleId, organization.id, 'vehicleId');
    if (input.transportCompanyId) await this.requireValidTransportCompany(input.transportCompanyId, organization.id, 'transportCompanyId');
    if (input.vehicleTypeId) await platformSettingsService.requireMasterById(input.vehicleTypeId, 'VEHICLE_TYPE', 'vehicleTypeId');

    if (input.entryType === 'RAW_MATERIAL') {
      if (!input.supplierId) {
        throw new ValidationError([{ field: 'supplierId', message: 'Supplier is required for a raw material gate entry' }]);
      }
      await this.requireValidSupplier(input.supplierId, organization.id, 'supplierId');
    } else if (input.dispatchType === 'CUSTOMER_DISPATCH') {
      if (!input.customerId) {
        throw new ValidationError([{ field: 'customerId', message: 'Customer is required for a customer dispatch' }]);
      }
      await this.requireValidCustomer(input.customerId, organization.id, 'customerId');
    }

    const items = input.items ?? [];
    for (const item of items) {
      await this.requireValidItem(item.itemId, organization.id, 'items');
      if (item.uomId) await platformSettingsService.requireMasterById(item.uomId, 'UOM', 'items');
    }
    if (input.itemCategoryId) await this.requireValidItemCategory(input.itemCategoryId, organization.id, 'itemCategoryId');

    const currencyMasterId = await this.resolveCurrencyMasterId(organization.id, userId, input.currencyMasterId);

    await withTransaction(async (db) => {
      const txRepository = new PostgresGateEntryRepository(db);

      await txRepository.update(
        gateEntryId,
        organization.id,
        {
          branchId: input.branchId,
          securityOfficer: input.securityOfficer ?? null,
          vehicleId: input.vehicleId,
          vehicleTypeId: input.vehicleTypeId ?? null,
          transportCompanyId: input.transportCompanyId ?? null,
          transportMode: input.transportMode ?? null,
          trailerNumber: input.trailerNumber ?? null,
          containerNumber: input.containerNumber ?? null,
          dispatchType: input.dispatchType ?? null,
          customerId: input.customerId ?? null,
          deliveryAddress: input.deliveryAddress ?? null,
          supplierId: input.supplierId ?? null,
          itemCategoryId: input.itemCategoryId ?? null,
          driverName: input.driverName ?? null,
          driverMobile: input.driverMobile ?? null,
          driverLicenseNo: input.driverLicenseNo ?? null,
          helperName: input.helperName ?? null,
          helperMobile: input.helperMobile ?? null,
          vehicleCapacity: input.vehicleCapacity ?? null,
          expectedLoadWeight: input.expectedLoadWeight ?? null,
          sealNumber: input.sealNumber ?? null,
          gpsAvailable: input.gpsAvailable ?? false,
          purpose: input.purpose ?? null,
          expectedExitTime: input.expectedExitTime ?? null,
          loadingBay: input.loadingBay ?? null,
          remarks: input.remarks ?? null,
          currencyMasterId,
        },
        userId,
      );
      await txRepository.replaceItems(
        gateEntryId,
        items.map((item) => ({ itemId: item.itemId, quantity: item.quantity ?? null, uomId: item.uomId ?? null })),
      );
      await txRepository.insertAuditLog(gateEntryId, 'UPDATED', existing.gateEntryStatus, existing.gateEntryStatus, userId, null);
    });

    const updated = await this.gateEntryRepository.findListItemById(gateEntryId, organization.id);
    if (!updated) {
      throw new Error('Gate entry was updated but could not be re-read immediately afterwards');
    }
    return updated;
  }

  async transitionStatus(gateEntryId: string, userId: string, action: GateEntryActionInput, remarks?: string): Promise<GateEntryListItem> {
    const statusCheck = await this.gateEntryRepository.findStatusCheckById(gateEntryId);
    if (!statusCheck) {
      throw new NotFoundError('Gate entry not found');
    }
    await this.requirePermission(userId, statusCheck.organizationId, 'EDIT');

    const transition = GATE_ENTRY_STATUS_TRANSITIONS[action];
    if (statusCheck.gateEntryStatus !== transition.from) {
      throw new ValidationError([
        {
          field: 'gateEntryStatus',
          message: `This gate entry is currently "${statusCheck.gateEntryStatus}" and cannot move to "${transition.to}" from here`,
        },
      ]);
    }

    await withTransaction(async (db) => {
      const txRepository = new PostgresGateEntryRepository(db);
      await txRepository.updateStatus(gateEntryId, statusCheck.organizationId, transition.to, userId);
      await txRepository.insertAuditLog(gateEntryId, transition.to === 'EXITED' ? 'EXIT' : this.auditActionFor(action), transition.from, transition.to, userId, remarks ?? null);
    });

    const updated = await this.gateEntryRepository.findListItemById(gateEntryId, statusCheck.organizationId);
    if (!updated) {
      throw new Error('Gate entry status was updated but could not be re-read immediately afterwards');
    }
    return updated;
  }

  async getGateEntryForEdit(gateEntryId: string, userId: string): Promise<GateEntryEditDetail | null> {
    const detail = await this.gateEntryRepository.findEditDetailByIdForUser(gateEntryId, userId);
    if (!detail) return null;
    await this.requirePermission(userId, detail.organizationId, 'VIEW');
    return detail;
  }

  async getGateEntryForView(gateEntryId: string, userId: string): Promise<GateEntryViewDetail | null> {
    const detail = await this.gateEntryRepository.findViewDetailByIdForUser(gateEntryId, userId);
    if (!detail) return null;
    await this.requirePermission(userId, detail.organizationId, 'VIEW');
    return detail;
  }

  private auditActionFor(action: GateEntryActionInput): string {
    switch (action) {
      case 'move-inside':
        return 'MOVE_INSIDE';
      case 'start-loading':
        return 'START_LOADING';
      case 'complete':
        return 'COMPLETE';
      case 'exit':
        return 'EXIT';
    }
  }

  private async resolveCurrencyMasterId(organizationId: string, userId: string, currencyMasterId: string | undefined): Promise<string> {
    if (currencyMasterId) {
      await platformSettingsService.requireMasterById(currencyMasterId, 'CURRENCY', 'currencyMasterId');
      return currencyMasterId;
    }
    const settings = await generalSettingsService.getSettings(organizationId, userId);
    return settings.defaultCurrencyMasterId;
  }

  private async requirePermission(userId: string, organizationId: string, action: ActionCode): Promise<void> {
    if (!(await authorizationService.hasPermission(userId, organizationId, 'VEHICLE_GATE_ENTRY', action))) {
      throw new ForbiddenError();
    }
  }

  private async requireAnyViewPermission(userId: string): Promise<void> {
    if (!(await authorizationService.hasAnyPermission(userId, 'VEHICLE_GATE_ENTRY', 'VIEW'))) {
      throw new ForbiddenError();
    }
  }

  private async requireEditableGateEntry(gateEntryId: string, userId: string) {
    const existing = await this.gateEntryRepository.findEditDetailByIdForUser(gateEntryId, userId);
    if (!existing) {
      throw new NotFoundError('Gate entry not found');
    }
    return existing;
  }

  private async requireAccessibleActiveOrganization(organizationId: string, userId: string, field: string) {
    const organization = await this.gateEntryRepository.findAccessibleOrganizationForUser(organizationId, userId);
    if (!organization) {
      throw new NotFoundError('Organization not found or not accessible');
    }
    if (organization.organizationStatus !== 'active') {
      throw new ValidationError([{ field, message: 'The selected organization is inactive and cannot accept new gate entries' }]);
    }
    return organization;
  }

  private async requireValidBranch(branchId: string, organizationId: string, field: string): Promise<void> {
    const branch = await this.gateEntryRepository.findBranchScopeCheckById(branchId);
    if (!branch || branch.organizationId !== organizationId) {
      throw new ValidationError([{ field, message: 'Selected branch does not belong to the selected organization' }]);
    }
    if (branch.status !== 'active') {
      throw new ValidationError([{ field, message: 'Selected branch is inactive' }]);
    }
  }

  private async requireValidVehicle(vehicleId: string, organizationId: string, field: string): Promise<void> {
    const vehicle = await this.gateEntryRepository.findVehicleScopeCheckById(vehicleId);
    if (!vehicle || vehicle.organizationId !== organizationId) {
      throw new ValidationError([{ field, message: 'Selected vehicle does not belong to the selected organization' }]);
    }
    if (vehicle.status !== 'active') {
      throw new ValidationError([{ field, message: 'Selected vehicle is inactive' }]);
    }
  }

  private async requireValidCustomer(customerId: string, organizationId: string, field: string): Promise<void> {
    const customer = await this.gateEntryRepository.findCustomerScopeCheckById(customerId);
    if (!customer || customer.organizationId !== organizationId) {
      throw new ValidationError([{ field, message: 'Selected customer does not belong to the selected organization' }]);
    }
    if (customer.status !== 'active') {
      throw new ValidationError([{ field, message: 'Selected customer is inactive' }]);
    }
  }

  private async requireValidSupplier(supplierId: string, organizationId: string, field: string): Promise<void> {
    const supplier = await this.gateEntryRepository.findSupplierScopeCheckById(supplierId);
    if (!supplier || supplier.organizationId !== organizationId) {
      throw new ValidationError([{ field, message: 'Selected supplier does not belong to the selected organization' }]);
    }
    if (supplier.status !== 'active') {
      throw new ValidationError([{ field, message: 'Selected supplier is inactive' }]);
    }
  }

  private async requireValidTransportCompany(transportCompanyId: string, organizationId: string, field: string): Promise<void> {
    const transportCompany = await this.gateEntryRepository.findTransportCompanyScopeCheckById(transportCompanyId);
    if (!transportCompany || transportCompany.organizationId !== organizationId) {
      throw new ValidationError([{ field, message: 'Selected transport company does not belong to the selected organization' }]);
    }
    if (transportCompany.status !== 'active') {
      throw new ValidationError([{ field, message: 'Selected transport company is inactive' }]);
    }
  }

  private async requireValidItem(itemId: string, organizationId: string, field: string): Promise<void> {
    const item = await this.gateEntryRepository.findItemScopeCheckById(itemId);
    if (!item || item.organizationId !== organizationId) {
      throw new ValidationError([{ field, message: 'One or more selected items do not belong to the selected organization' }]);
    }
    if (item.status !== 'active') {
      throw new ValidationError([{ field, message: 'One or more selected items are inactive' }]);
    }
  }

  private async requireValidItemCategory(itemCategoryId: string, organizationId: string, field: string): Promise<void> {
    const itemCategory = await this.gateEntryRepository.findItemCategoryScopeCheckById(itemCategoryId);
    if (!itemCategory || itemCategory.organizationId !== organizationId) {
      throw new ValidationError([{ field, message: 'Selected item category does not belong to the selected organization' }]);
    }
    if (itemCategory.status !== 'active') {
      throw new ValidationError([{ field, message: 'Selected item category is inactive' }]);
    }
  }

  private rethrowAsConflict(error: unknown): void {
    if (!isUniqueViolation(error)) return;
    if (error.constraint === 'uq_gate_entries_org_entry_no') {
      throw new ConflictError(GATE_ENTRY_NO_CONFLICT_MESSAGE, [{ field: 'gateEntryNo', message: GATE_ENTRY_NO_CONFLICT_MESSAGE }]);
    }
  }
}
