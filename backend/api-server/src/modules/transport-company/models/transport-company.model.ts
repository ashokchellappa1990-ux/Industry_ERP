export type TransportCompanyStatus = 'active' | 'inactive';

export interface TransportCompany {
  id: string;
  organizationId: string;
  tenantId: string;
  branchId: string | null;
  transportCompanyCode: string;
  transportCompanyName: string;
  /** Every transport company is also a supplier (supplier_type_id resolved to the TRANSPORT
   * common_master code) - its addresses, contacts and GSTIN all live against this linked supplier
   * row via the shared addresses/contacts/tax_registrations tables, not on this table. */
  supplierId: string;
  transportCompanyStatus: TransportCompanyStatus;
  remarks: string | null;
  createdBy: string | null;
  updatedBy: string | null;
  createdAt: Date;
  updatedAt: Date;
}

/** A transport company row for the list page / Vehicle Setup's Transporter picker - contactPerson/
 * phone/gstin are resolved via a join against the linked supplier's primary contact and GST tax
 * registration, not stored directly on this table. */
export interface TransportCompanyListItem {
  id: string;
  transportCompanyCode: string;
  transportCompanyName: string;
  organizationId: string;
  organizationName: string;
  organizationCode: string;
  branchId: string | null;
  branchName: string | null;
  contactPerson: string | null;
  phone: string | null;
  gstin: string | null;
  transportCompanyStatus: TransportCompanyStatus;
  createdAt: Date;
}

export interface TransportCompanyListFilters {
  search?: string;
  organizationId?: string;
  branchId?: string;
  transportCompanyStatus?: TransportCompanyStatus;
  createdAtFrom?: string;
  createdAtTo?: string;
}

export const TRANSPORT_COMPANY_LIST_SORTABLE_COLUMNS = {
  transportCompanyCode: 'tc.transport_company_code',
  transportCompanyName: 'tc.transport_company_name',
  organizationName: 'o.organization_name',
  phone: 'contact.mobile_number',
  transportCompanyStatus: 'tc.transport_company_status',
  createdAt: 'tc.created_at',
} as const;

export type TransportCompanyListSortColumn = keyof typeof TRANSPORT_COMPANY_LIST_SORTABLE_COLUMNS;

export interface TransportCompanyListQuery {
  filters: TransportCompanyListFilters;
  sortColumn: TransportCompanyListSortColumn;
  sortDirection: 'asc' | 'desc';
  page: number;
  pageSize: number;
}

export interface TransportCompanyListResult {
  items: TransportCompanyListItem[];
  totalCount: number;
}

export interface TransportCompanySummaryCounts {
  total: number;
  active: number;
  inactive: number;
}
