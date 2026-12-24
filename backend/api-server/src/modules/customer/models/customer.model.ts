export type CustomerStatus = 'active' | 'inactive';

export interface Customer {
  id: string;
  organizationId: string;
  tenantId: string;
  branchId: string | null;
  customerTypeId: string;
  entityNatureId: string | null;
  customerName: string;
  displayName: string | null;
  customerCode: string;
  businessDescription: string | null;
  website: string | null;
  paymentTermsId: string | null;
  creditPeriodDays: number | null;
  creditLimit: string | null;
  currencyCode: string | null;
  customerStatus: CustomerStatus;
  remarks: string | null;
  createdBy: string | null;
  updatedBy: string | null;
  createdAt: Date;
  updatedAt: Date;
}

/** A customer row for the customer list page, with master names resolved for display. */
export interface CustomerListItem {
  id: string;
  customerCode: string;
  customerName: string;
  displayName: string | null;
  organizationId: string;
  organizationName: string;
  organizationCode: string;
  branchId: string | null;
  branchName: string | null;
  customerTypeName: string;
  countryName: string;
  stateName: string;
  district: string | null;
  city: string;
  contactPerson: string | null;
  mobileNumber: string | null;
  customerStatus: CustomerStatus;
  createdAt: Date;
}

export interface CustomerListFilters {
  search?: string;
  organizationId?: string;
  branchId?: string;
  customerTypeId?: string;
  countryCode?: string;
  stateId?: string;
  /** 'organization' = org-wide customers only (branchId IS NULL); 'branch' = branch-scoped customers only. */
  customerScope?: 'organization' | 'branch';
  customerStatus?: CustomerStatus;
  createdAtFrom?: string;
  createdAtTo?: string;
}

export const CUSTOMER_LIST_SORTABLE_COLUMNS = {
  customerCode: 'cu.customer_code',
  customerName: 'cu.customer_name',
  organizationName: 'o.organization_name',
  customerTypeName: 'ct.master_name',
  // city lives on the shared addresses table (primary address), not on customers itself.
  city: 'addr.city',
  customerStatus: 'cu.customer_status',
  createdAt: 'cu.created_at',
} as const;

export type CustomerListSortColumn = keyof typeof CUSTOMER_LIST_SORTABLE_COLUMNS;

export interface CustomerListQuery {
  filters: CustomerListFilters;
  sortColumn: CustomerListSortColumn;
  sortDirection: 'asc' | 'desc';
  page: number;
  pageSize: number;
}

export interface CustomerListResult {
  items: CustomerListItem[];
  totalCount: number;
}

export interface CustomerSummaryCounts {
  total: number;
  active: number;
  inactive: number;
}
