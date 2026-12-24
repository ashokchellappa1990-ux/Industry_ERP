export type SupplierStatus = 'active' | 'inactive';

export interface Supplier {
  id: string;
  organizationId: string;
  tenantId: string;
  branchId: string | null;
  supplierTypeId: string;
  entityNatureId: string | null;
  supplierName: string;
  displayName: string | null;
  supplierCode: string;
  businessDescription: string | null;
  website: string | null;
  paymentTermsId: string | null;
  creditPeriodDays: number | null;
  currencyCode: string | null;
  supplierStatus: SupplierStatus;
  remarks: string | null;
  createdBy: string | null;
  updatedBy: string | null;
  createdAt: Date;
  updatedAt: Date;
}

/** A supplier row for the supplier list page, with master names resolved for display. */
export interface SupplierListItem {
  id: string;
  supplierCode: string;
  supplierName: string;
  displayName: string | null;
  organizationId: string;
  organizationName: string;
  organizationCode: string;
  branchId: string | null;
  branchName: string | null;
  supplierTypeName: string;
  countryName: string;
  stateName: string;
  district: string | null;
  city: string;
  contactPerson: string | null;
  mobileNumber: string | null;
  supplierStatus: SupplierStatus;
  createdAt: Date;
}

export interface SupplierListFilters {
  search?: string;
  organizationId?: string;
  branchId?: string;
  supplierTypeId?: string;
  /** Excludes the auto-created linked supplier every Transport Company master record owns (see migration 048) - these aren't real material suppliers. */
  excludeTransportLinked?: boolean;
  countryCode?: string;
  stateId?: string;
  /** 'organization' = org-wide suppliers only (branchId IS NULL); 'branch' = branch-scoped suppliers only. */
  supplierScope?: 'organization' | 'branch';
  supplierStatus?: SupplierStatus;
  createdAtFrom?: string;
  createdAtTo?: string;
}

export const SUPPLIER_LIST_SORTABLE_COLUMNS = {
  supplierCode: 's.supplier_code',
  supplierName: 's.supplier_name',
  organizationName: 'o.organization_name',
  supplierTypeName: 'st.master_name',
  city: 's.city',
  supplierStatus: 's.supplier_status',
  createdAt: 's.created_at',
} as const;

export type SupplierListSortColumn = keyof typeof SUPPLIER_LIST_SORTABLE_COLUMNS;

export interface SupplierListQuery {
  filters: SupplierListFilters;
  sortColumn: SupplierListSortColumn;
  sortDirection: 'asc' | 'desc';
  page: number;
  pageSize: number;
}

export interface SupplierListResult {
  items: SupplierListItem[];
  totalCount: number;
}

export interface SupplierSummaryCounts {
  total: number;
  active: number;
  inactive: number;
}
