export type SupplierPpConfigStatus = 'active' | 'inactive';

export interface SupplierPpConfig {
  id: string;
  organizationId: string;
  tenantId: string;
  branchId: string | null;
  supplierId: string;
  itemId: string;
  ppRate: string;
  effectiveFrom: string;
  configStatus: SupplierPpConfigStatus;
  createdBy: string | null;
  updatedBy: string | null;
  createdAt: Date;
  updatedAt: Date;
}

/** A row for the Supplier PP Config list, with supplier/item names resolved for display. */
export interface SupplierPpConfigListItem {
  id: string;
  organizationId: string;
  organizationName: string;
  organizationCode: string;
  supplierId: string;
  supplierName: string;
  itemId: string;
  itemName: string;
  ppRate: string;
  effectiveFrom: string;
  configStatus: SupplierPpConfigStatus;
  createdAt: Date;
}

export interface SupplierPpConfigListFilters {
  organizationId?: string;
  supplierId?: string;
  itemId?: string;
  configStatus?: SupplierPpConfigStatus;
}

export const SUPPLIER_PP_CONFIG_LIST_SORTABLE_COLUMNS = {
  supplierName: 's.supplier_name',
  itemName: 'i.item_name',
  ppRate: 'spc.pp_rate',
  effectiveFrom: 'spc.effective_from',
  configStatus: 'spc.config_status',
  createdAt: 'spc.created_at',
} as const;

export type SupplierPpConfigListSortColumn = keyof typeof SUPPLIER_PP_CONFIG_LIST_SORTABLE_COLUMNS;

export interface SupplierPpConfigListQuery {
  filters: SupplierPpConfigListFilters;
  sortColumn: SupplierPpConfigListSortColumn;
  sortDirection: 'asc' | 'desc';
  page: number;
  pageSize: number;
}

export interface SupplierPpConfigListResult {
  items: SupplierPpConfigListItem[];
  totalCount: number;
}

/** The single applicable PP rate for a supplier+item as of a given date, or null if none exists. */
export interface ApplicablePpRate {
  ppRate: string;
  effectiveFrom: string;
}
