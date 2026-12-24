import type { OrganizationStatus } from '../../../organization/models/organization.model';
import type {
  StorageLocation,
  StorageLocationListItem,
  StorageLocationListQuery,
  StorageLocationListResult,
  StorageLocationSummaryCounts,
} from '../../models/storage-location.model';
import type { CreateStorageLocationInput, UpdateStorageLocationInput } from '../../types/storage-location.types';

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

export interface AccessibleWarehouse {
  id: string;
  organizationId: string;
  branchId: string;
  warehouseName: string;
  warehouseStatus: 'active' | 'inactive';
}

export interface StorageLocationRepository {
  findAccessibleOrganizationForUser(organizationId: string, userId: string): Promise<AccessibleOrganization | null>;
  findBranchById(branchId: string): Promise<AccessibleBranch | null>;
  findWarehouseById(warehouseId: string): Promise<AccessibleWarehouse | null>;
  findParentCandidateById(storageLocationId: string): Promise<{ id: string; branchId: string; warehouseId: string | null; parentStorageLocationId: string | null; storageLocationStatus: 'active' | 'inactive' } | null>;
  list(userId: string, query: StorageLocationListQuery): Promise<StorageLocationListResult>;
  summaryCounts(userId: string): Promise<StorageLocationSummaryCounts>;
  create(input: CreateStorageLocationInput, createdBy: string): Promise<StorageLocation>;
  update(storageLocationId: string, input: UpdateStorageLocationInput, updatedBy: string): Promise<StorageLocation>;
  updateStatus(storageLocationId: string, status: 'active' | 'inactive', updatedBy: string): Promise<StorageLocation>;
  findById(storageLocationId: string): Promise<StorageLocation | null>;
  findListItemById(storageLocationId: string): Promise<StorageLocationListItem | null>;
  findByIdForUser(storageLocationId: string, userId: string): Promise<StorageLocation | null>;
  findActiveByBranchId(branchId: string): Promise<{ id: string; storageLocationCode: string; storageLocationName: string }[]>;
  findActiveByWarehouseId(warehouseId: string): Promise<{ id: string; storageLocationCode: string; storageLocationName: string }[]>;
}
