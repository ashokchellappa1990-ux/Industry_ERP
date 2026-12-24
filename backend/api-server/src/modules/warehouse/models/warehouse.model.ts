export type WarehouseStatus = 'active' | 'inactive';

export interface Warehouse {
  id: string;
  organizationId: string;
  tenantId: string;
  branchId: string;
  warehouseCode: string;
  warehouseName: string;
  warehouseTypeId: string;
  warehouseDescription: string | null;
  isDefault: boolean;
  storageLocationTrackingEnabled: boolean;
  allowMultipleProducts: boolean;
  allowNegativeStock: boolean;
  capacity: number | null;
  capacityUomId: string | null;
  warehouseStatus: WarehouseStatus;
  remarks: string | null;
  createdBy: string | null;
  updatedBy: string | null;
  createdAt: Date;
  updatedAt: Date;
}

/** A warehouse row for the warehouse list page, with master names resolved for display. */
export interface WarehouseListItem {
  id: string;
  warehouseCode: string;
  warehouseName: string;
  organizationId: string;
  organizationName: string;
  organizationCode: string;
  branchId: string;
  branchName: string;
  branchCode: string;
  warehouseTypeName: string;
  city: string;
  isDefault: boolean;
  warehouseStatus: WarehouseStatus;
  createdAt: Date;
}

export interface WarehouseListFilters {
  search?: string;
  organizationId?: string;
  branchId?: string;
  warehouseTypeId?: string;
  warehouseStatus?: WarehouseStatus;
  isDefault?: boolean;
  createdAtFrom?: string;
  createdAtTo?: string;
}

export const WAREHOUSE_LIST_SORTABLE_COLUMNS = {
  warehouseCode: 'w.warehouse_code',
  warehouseName: 'w.warehouse_name',
  organizationName: 'o.organization_name',
  branchName: 'b.branch_name',
  warehouseTypeName: 'wt.master_name',
  city: 'addr.city',
  warehouseStatus: 'w.warehouse_status',
  createdAt: 'w.created_at',
} as const;

export type WarehouseListSortColumn = keyof typeof WAREHOUSE_LIST_SORTABLE_COLUMNS;

export interface WarehouseListQuery {
  filters: WarehouseListFilters;
  sortColumn: WarehouseListSortColumn;
  sortDirection: 'asc' | 'desc';
  page: number;
  pageSize: number;
}

export interface WarehouseListResult {
  items: WarehouseListItem[];
  totalCount: number;
}

export interface WarehouseSummaryCounts {
  total: number;
  active: number;
  inactive: number;
}
