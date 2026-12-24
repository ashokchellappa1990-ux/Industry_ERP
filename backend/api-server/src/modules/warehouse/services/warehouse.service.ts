import { withTransaction } from '../../../core/database/transaction/transaction-manager';
import { isUniqueViolation } from '../../../core/database/pg-error.util';
import { authorizationService } from '../../../core/authorization/authorization.service';
import type { ActionCode } from '../../../core/authorization/permission.types';
import { ConflictError, ForbiddenError, NotFoundError, ValidationError } from '../../../core/exceptions/app-error';
import type { PlatformSettingsService } from '../../platform/services/platform-settings.service';
import type { WarehouseListItem, WarehouseListQuery, WarehouseListResult, WarehouseStatus, WarehouseSummaryCounts } from '../models/warehouse.model';
import { PostgresWarehouseAddressRepository, warehouseAddressRepository } from '../repositories/implementations/postgres-warehouse-address.repository';
import { PostgresWarehouseContactRepository, warehouseContactRepository } from '../repositories/implementations/postgres-warehouse-contact.repository';
import { PostgresWarehouseRepository } from '../repositories/implementations/postgres-warehouse.repository';
import type { AccessibleBranch, WarehouseRepository } from '../repositories/interfaces/warehouse.repository';
import type {
  CreateWarehouseInput,
  UpdateWarehouseInput,
  WarehouseAddressView,
  WarehouseContactView,
  WarehouseEditDetail,
  WarehouseViewDetail,
} from '../types/warehouse.types';

const MASTER_TYPES = {
  WAREHOUSE_TYPE: 'WAREHOUSE_TYPE',
  STATE: 'STATE',
  CAPACITY_UOM: 'CAPACITY_UOM',
} as const;

export class WarehouseService {
  constructor(
    private readonly warehouseRepository: WarehouseRepository,
    private readonly platformSettingsService: PlatformSettingsService,
  ) {}

  async listWarehouses(userId: string, query: WarehouseListQuery): Promise<WarehouseListResult> {
    await this.requireAnyViewPermission(userId);
    return this.warehouseRepository.list(userId, query);
  }

  async getSummaryCounts(userId: string): Promise<WarehouseSummaryCounts> {
    await this.requireAnyViewPermission(userId);
    return this.warehouseRepository.summaryCounts(userId);
  }

  async listActiveByBranch(branchId: string, userId: string): Promise<{ id: string; warehouseCode: string; warehouseName: string }[]> {
    await this.requireAnyViewPermission(userId);
    return this.warehouseRepository.findActiveByBranchId(branchId);
  }

  async createWarehouse(userId: string, input: CreateWarehouseInput): Promise<WarehouseListItem> {
    const organization = await this.requireAccessibleActiveOrganization(input.organizationId, userId, 'organizationId');
    await this.requirePermission(userId, organization.id, 'CREATE');
    const branch = await this.requireAccessibleActiveBranch(input.branchId, organization.id, 'branchId');
    await this.validateInput(input);

    try {
      const warehouseId = await withTransaction(async (db) => {
        const txWarehouseRepository = new PostgresWarehouseRepository(db);
        const txAddressRepository = new PostgresWarehouseAddressRepository(db);
        const txContactRepository = new PostgresWarehouseContactRepository(db);

        if (input.isDefault) {
          await txWarehouseRepository.clearOtherDefaultWarehouses(branch.id);
        }

        const warehouse = await txWarehouseRepository.create(input, userId);

        for (let index = 0; index < input.addresses.length; index += 1) {
          await txAddressRepository.create(warehouse.id, input.addresses[index], index === 0);
        }

        for (let index = 0; index < input.contacts.length; index += 1) {
          await txContactRepository.create(warehouse.id, input.contacts[index], index === 0);
        }

        return warehouse.id;
      });

      const created = await this.warehouseRepository.findListItemById(warehouseId);
      if (!created) {
        throw new Error('Warehouse was created but could not be re-read immediately afterwards');
      }
      return created;
    } catch (error) {
      this.rethrowAsConflictIfWarehouseCodeTaken(error);
      throw error;
    }
  }

  async updateWarehouse(warehouseId: string, userId: string, input: UpdateWarehouseInput): Promise<WarehouseListItem> {
    const existing = await this.warehouseRepository.findByIdForUser(warehouseId, userId);
    if (!existing) {
      throw new NotFoundError('Warehouse not found');
    }

    const organization = await this.requireAccessibleActiveOrganization(input.organizationId, userId, 'organizationId');
    await this.requirePermission(userId, organization.id, 'EDIT');
    const branch = await this.requireAccessibleActiveBranch(input.branchId, organization.id, 'branchId');
    await this.validateInput(input);

    const resolvedStatus: WarehouseStatus = input.warehouseStatus ?? existing.warehouseStatus;
    if (resolvedStatus === 'active' && branch.branchStatus !== 'active') {
      throw new ValidationError([{ field: 'warehouseStatus', message: 'The parent branch is inactive and cannot have an active warehouse' }]);
    }

    try {
      await withTransaction(async (db) => {
        const txWarehouseRepository = new PostgresWarehouseRepository(db);
        const txAddressRepository = new PostgresWarehouseAddressRepository(db);
        const txContactRepository = new PostgresWarehouseContactRepository(db);

        if (input.isDefault) {
          await txWarehouseRepository.clearOtherDefaultWarehouses(branch.id, warehouseId);
        }

        await txWarehouseRepository.update(warehouseId, { ...input, warehouseStatus: resolvedStatus }, userId);

        // Replace-all semantics for the child collections, matching the arrays the form submits -
        // simplest correct behaviour, consistent with how these are created in one shot.
        await txAddressRepository.deleteAllByWarehouseId(warehouseId);
        for (let index = 0; index < input.addresses.length; index += 1) {
          await txAddressRepository.create(warehouseId, input.addresses[index], index === 0);
        }

        await txContactRepository.deleteAllByWarehouseId(warehouseId);
        for (let index = 0; index < input.contacts.length; index += 1) {
          await txContactRepository.create(warehouseId, input.contacts[index], index === 0);
        }
      });
    } catch (error) {
      this.rethrowAsConflictIfWarehouseCodeTaken(error);
      throw error;
    }

    const updated = await this.warehouseRepository.findListItemById(warehouseId);
    if (!updated) {
      throw new Error('Warehouse was updated but could not be re-read immediately afterwards');
    }
    return updated;
  }

  async updateWarehouseStatus(warehouseId: string, userId: string, status: WarehouseStatus): Promise<WarehouseListItem> {
    const existing = await this.warehouseRepository.findByIdForUser(warehouseId, userId);
    if (!existing) {
      throw new NotFoundError('Warehouse not found');
    }

    await this.requirePermission(userId, existing.organizationId, 'STATUS_TOGGLE');

    if (status === 'active') {
      const organization = await this.requireAccessibleOrganization(existing.organizationId, userId);
      const branch = await this.warehouseRepository.findBranchById(existing.branchId);
      if (organization.organizationStatus !== 'active' || !branch || branch.branchStatus !== 'active') {
        throw new ValidationError([{ field: 'warehouseStatus', message: 'The parent branch or organization is inactive and cannot have an active warehouse' }]);
      }
    }

    await this.warehouseRepository.updateStatus(warehouseId, status, userId);
    const updated = await this.warehouseRepository.findListItemById(warehouseId);
    if (!updated) {
      throw new Error('Warehouse status was updated but could not be re-read immediately afterwards');
    }
    return updated;
  }

  async getWarehouseForEdit(warehouseId: string, userId: string): Promise<WarehouseEditDetail | null> {
    const warehouse = await this.warehouseRepository.findByIdForUser(warehouseId, userId);
    if (!warehouse) return null;
    await this.requirePermission(userId, warehouse.organizationId, 'VIEW');

    const [addresses, contacts] = await Promise.all([
      warehouseAddressRepository.findAllByWarehouseId(warehouse.id),
      warehouseContactRepository.findAllByWarehouseId(warehouse.id),
    ]);

    return {
      id: warehouse.id,
      organizationId: warehouse.organizationId,
      branchId: warehouse.branchId,
      warehouseCode: warehouse.warehouseCode,
      warehouseName: warehouse.warehouseName,
      warehouseTypeId: warehouse.warehouseTypeId,
      warehouseDescription: warehouse.warehouseDescription ?? undefined,
      addresses: addresses.map((address) => ({
        addressLine1: address.addressLine1,
        addressLine2: address.addressLine2 ?? undefined,
        countryCode: address.countryCode,
        stateId: address.stateId,
        district: address.district ?? undefined,
        city: address.city,
        postalCode: address.postalCode ?? undefined,
      })),
      contacts: contacts.map((contact) => ({
        contactPerson: contact.contactPerson,
        mobileNumber: contact.mobileNumber ?? undefined,
        email: contact.email ?? undefined,
        landlineNumber: contact.landlineNumber ?? undefined,
      })),
      isDefault: warehouse.isDefault,
      storageLocationTrackingEnabled: warehouse.storageLocationTrackingEnabled,
      allowMultipleProducts: warehouse.allowMultipleProducts,
      allowNegativeStock: warehouse.allowNegativeStock,
      capacity: warehouse.capacity ?? undefined,
      capacityUomId: warehouse.capacityUomId ?? undefined,
      remarks: warehouse.remarks ?? undefined,
      warehouseStatus: warehouse.warehouseStatus,
    };
  }

  async getWarehouseForView(warehouseId: string, userId: string): Promise<WarehouseViewDetail | null> {
    const warehouse = await this.warehouseRepository.findByIdForUser(warehouseId, userId);
    if (!warehouse) return null;

    const organization = await this.requireAccessibleOrganization(warehouse.organizationId, userId);
    await this.requirePermission(userId, organization.id, 'VIEW');
    const branch = await this.warehouseRepository.findBranchById(warehouse.branchId);

    const [warehouseTypeName, capacityUomName, storageLocationCount, addresses, contacts] = await Promise.all([
      this.resolveMasterName(warehouse.warehouseTypeId, MASTER_TYPES.WAREHOUSE_TYPE),
      warehouse.capacityUomId ? this.resolveMasterName(warehouse.capacityUomId, MASTER_TYPES.CAPACITY_UOM) : Promise.resolve(null),
      this.warehouseRepository.countStorageLocations(warehouse.id),
      warehouseAddressRepository.findAllByWarehouseId(warehouse.id),
      warehouseContactRepository.findAllByWarehouseId(warehouse.id),
    ]);

    const addressViews: WarehouseAddressView[] = await Promise.all(
      addresses.map(async (address) => ({
        addressLine1: address.addressLine1,
        addressLine2: address.addressLine2,
        countryName: await this.resolveCountryName(address.countryCode),
        stateName: await this.resolveMasterName(address.stateId, MASTER_TYPES.STATE),
        district: address.district,
        city: address.city,
        postalCode: address.postalCode,
        isPrimary: address.isPrimary,
      })),
    );

    const contactViews: WarehouseContactView[] = contacts.map((contact) => ({
      contactPerson: contact.contactPerson,
      mobileNumber: contact.mobileNumber,
      email: contact.email,
      landlineNumber: contact.landlineNumber,
      isPrimary: contact.isPrimary,
    }));

    return {
      id: warehouse.id,
      organizationName: organization.organizationName,
      organizationCode: organization.organizationCode,
      branchName: branch?.branchName ?? '',
      branchCode: branch?.branchCode ?? '',
      warehouseCode: warehouse.warehouseCode,
      warehouseName: warehouse.warehouseName,
      warehouseTypeName,
      warehouseDescription: warehouse.warehouseDescription,
      addresses: addressViews,
      contacts: contactViews,
      isDefault: warehouse.isDefault,
      storageLocationTrackingEnabled: warehouse.storageLocationTrackingEnabled,
      allowMultipleProducts: warehouse.allowMultipleProducts,
      allowNegativeStock: warehouse.allowNegativeStock,
      capacity: warehouse.capacity,
      capacityUomName,
      warehouseStatus: warehouse.warehouseStatus,
      remarks: warehouse.remarks,
      storageLocationCount,
      createdAt: warehouse.createdAt,
      updatedAt: warehouse.updatedAt,
    };
  }

  private async requirePermission(userId: string, organizationId: string, action: ActionCode): Promise<void> {
    if (!(await authorizationService.hasPermission(userId, organizationId, 'WAREHOUSE', action))) {
      throw new ForbiddenError();
    }
  }

  private async requireAnyViewPermission(userId: string): Promise<void> {
    if (!(await authorizationService.hasAnyPermission(userId, 'WAREHOUSE', 'VIEW'))) {
      throw new ForbiddenError();
    }
  }

  private async requireAccessibleOrganization(organizationId: string, userId: string) {
    const organization = await this.warehouseRepository.findAccessibleOrganizationForUser(organizationId, userId);
    if (!organization) {
      throw new NotFoundError('Organization not found or not accessible');
    }
    return organization;
  }

  private async requireAccessibleActiveOrganization(organizationId: string, userId: string, field: string) {
    const organization = await this.requireAccessibleOrganization(organizationId, userId);
    if (organization.organizationStatus !== 'active') {
      throw new ValidationError([{ field, message: 'The selected organization is inactive and cannot accept new warehouses' }]);
    }
    return organization;
  }

  private async requireAccessibleActiveBranch(branchId: string, organizationId: string, field: string): Promise<AccessibleBranch> {
    const branch = await this.warehouseRepository.findBranchById(branchId);
    if (!branch || branch.organizationId !== organizationId) {
      throw new ValidationError([{ field, message: 'Selected branch does not belong to the selected organization' }]);
    }
    if (branch.branchStatus !== 'active') {
      throw new ValidationError([{ field, message: 'The selected branch is inactive and cannot accept new warehouses' }]);
    }
    return branch;
  }

  private rethrowAsConflictIfWarehouseCodeTaken(error: unknown): void {
    if (isUniqueViolation(error) && error.constraint === 'uq_warehouses_branch_code') {
      throw new ConflictError('Warehouse Code already exists under the selected branch', [
        { field: 'warehouseCode', message: 'Warehouse Code already exists under the selected branch' },
      ]);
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

  private async resolveCountryName(countryCode: string): Promise<string> {
    try {
      const country = await this.platformSettingsService.requireCountry(countryCode, 'countryCode');
      return country.name;
    } catch {
      return countryCode;
    }
  }

  private async validateInput(input: CreateWarehouseInput): Promise<void> {
    await this.platformSettingsService.requireMasterById(input.warehouseTypeId, MASTER_TYPES.WAREHOUSE_TYPE, 'warehouseTypeId');

    if (input.capacityUomId) {
      await this.platformSettingsService.requireMasterById(input.capacityUomId, MASTER_TYPES.CAPACITY_UOM, 'capacityUomId');
    }

    if (input.addresses.length === 0) {
      throw new ValidationError([{ field: 'addresses', message: 'At least one address is required' }]);
    }
    for (let index = 0; index < input.addresses.length; index += 1) {
      const address = input.addresses[index];
      await this.platformSettingsService.requireCountry(address.countryCode, `addresses.${index}.countryCode`);

      const state = await this.platformSettingsService.requireMasterById(address.stateId, MASTER_TYPES.STATE, `addresses.${index}.stateId`);
      if (state.countryCode !== address.countryCode) {
        throw new ValidationError([{ field: `addresses.${index}.stateId`, message: 'Selected state does not belong to the selected country' }]);
      }
    }
  }
}
