import type { OrganizationStatus } from '../../../organization/models/organization.model';
import type { Warehouse, WarehouseListItem, WarehouseListQuery, WarehouseListResult, WarehouseSummaryCounts } from '../../models/warehouse.model';
import type { CreateWarehouseInput, UpdateWarehouseInput } from '../../types/warehouse.types';

export interface AccessibleOrganization {
  id: string;
  organizationCode: string;
  organizationName: string;
  organizationStatus: OrganizationStatus;
}

export interface AccessibleBranch {
  id: string;
  organizationId: string;
  branchCode: string;
  branchName: string;
  branchStatus: 'active' | 'inactive';
}

export interface WarehouseRepository {
  findAccessibleOrganizationForUser(organizationId: string, userId: string): Promise<AccessibleOrganization | null>;
  findBranchById(branchId: string): Promise<AccessibleBranch | null>;
  clearOtherDefaultWarehouses(branchId: string, excludeWarehouseId?: string): Promise<void>;
  list(userId: string, query: WarehouseListQuery): Promise<WarehouseListResult>;
  summaryCounts(userId: string): Promise<WarehouseSummaryCounts>;
  create(input: CreateWarehouseInput, createdBy: string): Promise<Warehouse>;
  update(warehouseId: string, input: UpdateWarehouseInput, updatedBy: string): Promise<Warehouse>;
  updateStatus(warehouseId: string, status: 'active' | 'inactive', updatedBy: string): Promise<Warehouse>;
  findById(warehouseId: string): Promise<Warehouse | null>;
  findListItemById(warehouseId: string): Promise<WarehouseListItem | null>;
  findByIdForUser(warehouseId: string, userId: string): Promise<Warehouse | null>;
  findActiveByBranchId(branchId: string): Promise<{ id: string; warehouseCode: string; warehouseName: string }[]>;
  countStorageLocations(warehouseId: string): Promise<number>;
}
