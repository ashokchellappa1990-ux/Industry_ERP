import { isUniqueViolation } from '../../../core/database/pg-error.util';
import { authorizationService } from '../../../core/authorization/authorization.service';
import type { ActionCode } from '../../../core/authorization/permission.types';
import { ConflictError, ForbiddenError, NotFoundError, ValidationError } from '../../../core/exceptions/app-error';
import type { PlatformSettingsService } from '../../platform/services/platform-settings.service';
import type {
  StorageLocationListItem,
  StorageLocationListQuery,
  StorageLocationListResult,
  StorageLocationStatus,
  StorageLocationSummaryCounts,
} from '../models/storage-location.model';
import type { AccessibleBranch, AccessibleWarehouse, StorageLocationRepository } from '../repositories/interfaces/storage-location.repository';
import type {
  CreateStorageLocationInput,
  StorageLocationEditDetail,
  StorageLocationViewDetail,
  UpdateStorageLocationInput,
} from '../types/storage-location.types';

const MASTER_TYPES = {
  STORAGE_LOCATION_TYPE: 'STORAGE_LOCATION_TYPE',
  CAPACITY_UOM: 'CAPACITY_UOM',
} as const;

const MAX_PARENT_CHAIN_DEPTH = 20;

export class StorageLocationService {
  constructor(
    private readonly storageLocationRepository: StorageLocationRepository,
    private readonly platformSettingsService: PlatformSettingsService,
  ) {}

  async listStorageLocations(userId: string, query: StorageLocationListQuery): Promise<StorageLocationListResult> {
    await this.requireAnyViewPermission(userId);
    return this.storageLocationRepository.list(userId, query);
  }

  async getSummaryCounts(userId: string): Promise<StorageLocationSummaryCounts> {
    await this.requireAnyViewPermission(userId);
    return this.storageLocationRepository.summaryCounts(userId);
  }

  async listActiveByBranch(branchId: string, userId: string): Promise<{ id: string; storageLocationCode: string; storageLocationName: string }[]> {
    await this.requireAnyViewPermission(userId);
    return this.storageLocationRepository.findActiveByBranchId(branchId);
  }

  async listActiveByWarehouse(warehouseId: string, userId: string): Promise<{ id: string; storageLocationCode: string; storageLocationName: string }[]> {
    await this.requireAnyViewPermission(userId);
    return this.storageLocationRepository.findActiveByWarehouseId(warehouseId);
  }

  async createStorageLocation(userId: string, input: CreateStorageLocationInput): Promise<StorageLocationListItem> {
    const organization = await this.requireAccessibleActiveOrganization(input.organizationId, userId, 'organizationId');
    await this.requirePermission(userId, organization.id, 'CREATE');
    const branch = await this.requireAccessibleActiveBranch(input.branchId, organization.id, 'branchId');

    let warehouse: AccessibleWarehouse | undefined;
    if (input.warehouseId) {
      warehouse = await this.requireValidWarehouse(input.warehouseId, organization.id, branch.id, 'warehouseId');
    }

    if (input.parentStorageLocationId) {
      await this.requireValidParent(input.parentStorageLocationId, branch.id, input.warehouseId ?? null, null, 'parentStorageLocationId');
    }

    await this.validateInput(input);

    try {
      const created = await this.storageLocationRepository.create(input, userId);
      const listItem = await this.storageLocationRepository.findListItemById(created.id);
      if (!listItem) {
        throw new Error('Storage Location was created but could not be re-read immediately afterwards');
      }
      return listItem;
    } catch (error) {
      this.rethrowAsConflictIfCodeTaken(error, input.warehouseId ?? warehouse?.id ?? null);
      throw error;
    }
  }

  async updateStorageLocation(storageLocationId: string, userId: string, input: UpdateStorageLocationInput): Promise<StorageLocationListItem> {
    const existing = await this.storageLocationRepository.findByIdForUser(storageLocationId, userId);
    if (!existing) {
      throw new NotFoundError('Storage Location not found');
    }

    const organization = await this.requireAccessibleActiveOrganization(input.organizationId, userId, 'organizationId');
    await this.requirePermission(userId, organization.id, 'EDIT');
    const branch = await this.requireAccessibleActiveBranch(input.branchId, organization.id, 'branchId');

    let warehouse: AccessibleWarehouse | undefined;
    if (input.warehouseId) {
      warehouse = await this.requireValidWarehouse(input.warehouseId, organization.id, branch.id, 'warehouseId');
    }

    if (input.parentStorageLocationId) {
      await this.requireValidParent(input.parentStorageLocationId, branch.id, input.warehouseId ?? null, storageLocationId, 'parentStorageLocationId');
    }

    await this.validateInput(input);

    const resolvedStatus: StorageLocationStatus = input.storageLocationStatus ?? existing.storageLocationStatus;
    if (resolvedStatus === 'active') {
      if (branch.branchStatus !== 'active') {
        throw new ValidationError([{ field: 'storageLocationStatus', message: 'The parent branch is inactive and cannot have an active storage location' }]);
      }
      if (warehouse && warehouse.warehouseStatus !== 'active') {
        throw new ValidationError([{ field: 'storageLocationStatus', message: 'The parent warehouse is inactive and cannot have an active storage location' }]);
      }
    }

    try {
      await this.storageLocationRepository.update(storageLocationId, { ...input, storageLocationStatus: resolvedStatus }, userId);
    } catch (error) {
      this.rethrowAsConflictIfCodeTaken(error, input.warehouseId ?? warehouse?.id ?? null);
      throw error;
    }

    const updated = await this.storageLocationRepository.findListItemById(storageLocationId);
    if (!updated) {
      throw new Error('Storage Location was updated but could not be re-read immediately afterwards');
    }
    return updated;
  }

  async updateStorageLocationStatus(storageLocationId: string, userId: string, status: StorageLocationStatus): Promise<StorageLocationListItem> {
    const existing = await this.storageLocationRepository.findByIdForUser(storageLocationId, userId);
    if (!existing) {
      throw new NotFoundError('Storage Location not found');
    }

    await this.requirePermission(userId, existing.organizationId, 'STATUS_TOGGLE');

    if (status === 'active') {
      const organization = await this.requireAccessibleOrganization(existing.organizationId, userId);
      const branch = await this.storageLocationRepository.findBranchById(existing.branchId);
      const warehouse = existing.warehouseId ? await this.storageLocationRepository.findWarehouseById(existing.warehouseId) : null;

      if (organization.organizationStatus !== 'active' || !branch || branch.branchStatus !== 'active') {
        throw new ValidationError([
          { field: 'storageLocationStatus', message: 'The parent branch or organization is inactive and cannot have an active storage location' },
        ]);
      }
      if (existing.warehouseId && (!warehouse || warehouse.warehouseStatus !== 'active')) {
        throw new ValidationError([{ field: 'storageLocationStatus', message: 'The parent warehouse is inactive and cannot have an active storage location' }]);
      }
    }

    await this.storageLocationRepository.updateStatus(storageLocationId, status, userId);
    const updated = await this.storageLocationRepository.findListItemById(storageLocationId);
    if (!updated) {
      throw new Error('Storage Location status was updated but could not be re-read immediately afterwards');
    }
    return updated;
  }

  async getStorageLocationForEdit(storageLocationId: string, userId: string): Promise<StorageLocationEditDetail | null> {
    const storageLocation = await this.storageLocationRepository.findByIdForUser(storageLocationId, userId);
    if (!storageLocation) return null;
    await this.requirePermission(userId, storageLocation.organizationId, 'VIEW');

    return {
      id: storageLocation.id,
      organizationId: storageLocation.organizationId,
      branchId: storageLocation.branchId,
      warehouseId: storageLocation.warehouseId ?? undefined,
      storageLocationCode: storageLocation.storageLocationCode,
      storageLocationName: storageLocation.storageLocationName,
      storageLocationTypeId: storageLocation.storageLocationTypeId,
      description: storageLocation.description ?? undefined,
      parentStorageLocationId: storageLocation.parentStorageLocationId ?? undefined,
      capacity: storageLocation.capacity ?? undefined,
      capacityUomId: storageLocation.capacityUomId ?? undefined,
      inventoryTrackingEnabled: storageLocation.inventoryTrackingEnabled,
      allowMultipleProducts: storageLocation.allowMultipleProducts,
      allowNegativeStock: storageLocation.allowNegativeStock,
      remarks: storageLocation.remarks ?? undefined,
      storageLocationStatus: storageLocation.storageLocationStatus,
    };
  }

  async getStorageLocationForView(storageLocationId: string, userId: string): Promise<StorageLocationViewDetail | null> {
    const storageLocation = await this.storageLocationRepository.findByIdForUser(storageLocationId, userId);
    if (!storageLocation) return null;

    const organization = await this.requireAccessibleOrganization(storageLocation.organizationId, userId);
    await this.requirePermission(userId, organization.id, 'VIEW');
    const branch = await this.storageLocationRepository.findBranchById(storageLocation.branchId);
    const warehouse = storageLocation.warehouseId ? await this.storageLocationRepository.findWarehouseById(storageLocation.warehouseId) : null;
    const parent = storageLocation.parentStorageLocationId ? await this.storageLocationRepository.findById(storageLocation.parentStorageLocationId) : null;

    const [storageLocationTypeName, capacityUomName] = await Promise.all([
      this.resolveMasterName(storageLocation.storageLocationTypeId, MASTER_TYPES.STORAGE_LOCATION_TYPE),
      storageLocation.capacityUomId ? this.resolveMasterName(storageLocation.capacityUomId, MASTER_TYPES.CAPACITY_UOM) : Promise.resolve(null),
    ]);

    return {
      id: storageLocation.id,
      organizationName: organization.organizationName,
      organizationCode: organization.organizationCode,
      branchName: branch?.branchName ?? '',
      branchCode: branch?.branchCode ?? '',
      warehouseName: warehouse?.warehouseName ?? null,
      storageLocationCode: storageLocation.storageLocationCode,
      storageLocationName: storageLocation.storageLocationName,
      storageLocationTypeName,
      description: storageLocation.description,
      parentStorageLocationName: parent?.storageLocationName ?? null,
      capacity: storageLocation.capacity,
      capacityUomName,
      inventoryTrackingEnabled: storageLocation.inventoryTrackingEnabled,
      allowMultipleProducts: storageLocation.allowMultipleProducts,
      allowNegativeStock: storageLocation.allowNegativeStock,
      storageLocationStatus: storageLocation.storageLocationStatus,
      remarks: storageLocation.remarks,
      createdAt: storageLocation.createdAt,
      updatedAt: storageLocation.updatedAt,
    };
  }

  private async requirePermission(userId: string, organizationId: string, action: ActionCode): Promise<void> {
    if (!(await authorizationService.hasPermission(userId, organizationId, 'STORAGE_LOCATION', action))) {
      throw new ForbiddenError();
    }
  }

  private async requireAnyViewPermission(userId: string): Promise<void> {
    if (!(await authorizationService.hasAnyPermission(userId, 'STORAGE_LOCATION', 'VIEW'))) {
      throw new ForbiddenError();
    }
  }

  private async requireAccessibleOrganization(organizationId: string, userId: string) {
    const organization = await this.storageLocationRepository.findAccessibleOrganizationForUser(organizationId, userId);
    if (!organization) {
      throw new NotFoundError('Organization not found or not accessible');
    }
    return organization;
  }

  private async requireAccessibleActiveOrganization(organizationId: string, userId: string, field: string) {
    const organization = await this.requireAccessibleOrganization(organizationId, userId);
    if (organization.organizationStatus !== 'active') {
      throw new ValidationError([{ field, message: 'The selected organization is inactive and cannot accept new storage locations' }]);
    }
    return organization;
  }

  private async requireAccessibleActiveBranch(branchId: string, organizationId: string, field: string): Promise<AccessibleBranch> {
    const branch = await this.storageLocationRepository.findBranchById(branchId);
    if (!branch || branch.organizationId !== organizationId) {
      throw new ValidationError([{ field, message: 'Selected branch does not belong to the selected organization' }]);
    }
    if (branch.branchStatus !== 'active') {
      throw new ValidationError([{ field, message: 'The selected branch is inactive and cannot accept new storage locations' }]);
    }
    return branch;
  }

  private async requireValidWarehouse(warehouseId: string, organizationId: string, branchId: string, field: string): Promise<AccessibleWarehouse> {
    const warehouse = await this.storageLocationRepository.findWarehouseById(warehouseId);
    if (!warehouse || warehouse.organizationId !== organizationId || warehouse.branchId !== branchId) {
      throw new ValidationError([{ field, message: 'Selected warehouse does not belong to the selected branch' }]);
    }
    if (warehouse.warehouseStatus !== 'active') {
      throw new ValidationError([{ field, message: 'Selected warehouse is inactive' }]);
    }
    return warehouse;
  }

  private async requireValidParent(
    parentStorageLocationId: string,
    branchId: string,
    warehouseId: string | null,
    selfId: string | null,
    field: string,
  ): Promise<void> {
    if (selfId && parentStorageLocationId === selfId) {
      throw new ValidationError([{ field, message: 'A storage location cannot be its own parent' }]);
    }

    const parent = await this.storageLocationRepository.findParentCandidateById(parentStorageLocationId);
    if (!parent || parent.branchId !== branchId || parent.warehouseId !== warehouseId) {
      throw new ValidationError([{ field, message: 'Selected parent storage location does not belong to the same branch and warehouse scope' }]);
    }
    if (parent.storageLocationStatus !== 'active') {
      throw new ValidationError([{ field, message: 'Selected parent storage location is inactive' }]);
    }

    let currentId: string | null = parent.parentStorageLocationId;
    let depth = 0;
    while (currentId) {
      if (selfId && currentId === selfId) {
        throw new ValidationError([{ field, message: 'Selected parent storage location would create a circular hierarchy' }]);
      }
      if (depth >= MAX_PARENT_CHAIN_DEPTH) {
        throw new ValidationError([{ field, message: 'Storage location hierarchy is too deep' }]);
      }
      const ancestor: { id: string; branchId: string; warehouseId: string | null; parentStorageLocationId: string | null; storageLocationStatus: 'active' | 'inactive' } | null =
        await this.storageLocationRepository.findParentCandidateById(currentId);
      if (!ancestor) break;
      currentId = ancestor.parentStorageLocationId;
      depth += 1;
    }
  }

  private rethrowAsConflictIfCodeTaken(error: unknown, warehouseId: string | null): void {
    if (!isUniqueViolation(error)) return;
    if (error.constraint === 'uq_storage_locations_branch_code' || error.constraint === 'uq_storage_locations_warehouse_code') {
      const scopeMessage = warehouseId
        ? 'Storage Location Code already exists under the selected warehouse'
        : 'Storage Location Code already exists under the selected branch';
      throw new ConflictError(scopeMessage, [{ field: 'storageLocationCode', message: scopeMessage }]);
    }
  }

  private async resolveMasterName(id: string, masterType: string): Promise<string> {
    try {
      const master = await this.platformSettingsService.requireMasterById(id, masterType, 'id');
      return master.masterName;
    } catch {
      return id;
    }
  }

  private async validateInput(input: CreateStorageLocationInput): Promise<void> {
    await this.platformSettingsService.requireMasterById(input.storageLocationTypeId, MASTER_TYPES.STORAGE_LOCATION_TYPE, 'storageLocationTypeId');

    if (input.capacityUomId) {
      await this.platformSettingsService.requireMasterById(input.capacityUomId, MASTER_TYPES.CAPACITY_UOM, 'capacityUomId');
    }
  }
}
