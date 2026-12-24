export type StorageLocationStatus = 'active' | 'inactive';
export type StorageStructure = 'branch' | 'warehouse';

export interface StorageLocation {
  id: string;
  organizationId: string;
  tenantId: string;
  branchId: string;
  warehouseId: string | null;
  storageLocationCode: string;
  storageLocationName: string;
  storageLocationTypeId: string;
  description: string | null;
  parentStorageLocationId: string | null;
  capacity: number | null;
  capacityUomId: string | null;
  inventoryTrackingEnabled: boolean;
  allowMultipleProducts: boolean;
  allowNegativeStock: boolean;
  storageLocationStatus: StorageLocationStatus;
  remarks: string | null;
  createdBy: string | null;
  updatedBy: string | null;
  createdAt: Date;
  updatedAt: Date;
}

/** A storage location row for the list page, with master names resolved for display. */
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
  createdAt: Date;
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

export const STORAGE_LOCATION_LIST_SORTABLE_COLUMNS = {
  storageLocationCode: 'sl.storage_location_code',
  storageLocationName: 'sl.storage_location_name',
  organizationName: 'o.organization_name',
  branchName: 'b.branch_name',
  warehouseName: 'w.warehouse_name',
  storageLocationTypeName: 'slt.master_name',
  storageLocationStatus: 'sl.storage_location_status',
  createdAt: 'sl.created_at',
} as const;

export type StorageLocationListSortColumn = keyof typeof STORAGE_LOCATION_LIST_SORTABLE_COLUMNS;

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
