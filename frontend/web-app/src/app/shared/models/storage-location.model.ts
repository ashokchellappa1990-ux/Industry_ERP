export type StorageLocationStatus = 'active' | 'inactive';
export type StorageStructure = 'branch' | 'warehouse';

export interface CreateStorageLocationRequest {
  organizationId: string;
  branchId: string;
  warehouseId?: string;
  storageLocationCode: string;
  storageLocationName: string;
  storageLocationTypeId: string;
  description?: string;
  parentStorageLocationId?: string;
  capacity?: number;
  capacityUomId?: string;
  inventoryTrackingEnabled: boolean;
  allowMultipleProducts: boolean;
  allowNegativeStock: boolean;
  remarks?: string;
}

export interface UpdateStorageLocationRequest extends CreateStorageLocationRequest {
  storageLocationStatus?: StorageLocationStatus;
}

/** Full editable detail for the storage location setup form's edit mode. */
export interface StorageLocationEditDetail extends CreateStorageLocationRequest {
  id: string;
  storageLocationStatus: StorageLocationStatus;
}

/** Fully name-resolved, read-only storage location detail - everything the View page shows. */
export interface StorageLocationViewDetail {
  id: string;
  organizationName: string;
  organizationCode: string;
  branchName: string;
  branchCode: string;
  warehouseName: string | null;
  storageLocationCode: string;
  storageLocationName: string;
  storageLocationTypeName: string;
  description: string | null;
  parentStorageLocationName: string | null;
  capacity: number | null;
  capacityUomName: string | null;
  inventoryTrackingEnabled: boolean;
  allowMultipleProducts: boolean;
  allowNegativeStock: boolean;
  storageLocationStatus: StorageLocationStatus;
  remarks: string | null;
  createdAt: string;
  updatedAt: string;
}

/** A storage location row for the storage location list page. */
export interface StorageLocationListItem {
  id: string;
  storageLocationCode: string;
  storageLocationName: string;
  organizationId: string;
  organizationName: string;
  branchId: string;
  branchName: string;
  storageStructure: StorageStructure;
  warehouseId: string | null;
  warehouseName: string | null;
  storageLocationTypeName: string;
  capacity: number | null;
  capacityUomName: string | null;
  storageLocationStatus: StorageLocationStatus;
  createdAt: string;
}

export interface StorageLocationListFilters {
  search?: string;
  organizationId?: string;
  branchId?: string;
  warehouseId?: string;
  storageLocationTypeId?: string;
  storageStructure?: StorageStructure;
  storageLocationStatus?: StorageLocationStatus;
  createdAtFrom?: string;
  createdAtTo?: string;
}

export type StorageLocationListSortColumn =
  | 'storageLocationCode'
  | 'storageLocationName'
  | 'organizationName'
  | 'branchName'
  | 'warehouseName'
  | 'storageLocationTypeName'
  | 'storageLocationStatus'
  | 'createdAt';

export interface StorageLocationListQuery {
  filters: StorageLocationListFilters;
  sortColumn: StorageLocationListSortColumn;
  sortDirection: 'asc' | 'desc';
  page: number;
  pageSize: number;
}

export interface StorageLocationListResult {
  items: StorageLocationListItem[];
  totalCount: number;
}

export interface StorageLocationSummaryCounts {
  total: number;
  active: number;
  inactive: number;
}

export interface StorageLocationOption {
  id: string;
  storageLocationCode: string;
  storageLocationName: string;
}
