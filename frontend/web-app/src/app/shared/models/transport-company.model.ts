import type { AddressView, ContactView, CreateAddressRequest, CreateContactRequest } from './supplier.model';

export type TransportCompanyStatus = 'active' | 'inactive';

export interface CreateTransportCompanyRequest {
  organizationId: string;
  /** Omitted = "Associated With: Whole Organization"; set = "Associated With: Specific Branch". */
  branchId?: string;
  transportCompanyCode: string;
  transportCompanyName: string;
  /** Captured as a single GSTIN here, stored as a tax_registrations row (tax type IN-GST) on the
   * linked supplier record every transport company auto-creates/maintains underneath it. */
  gstin?: string;
  addresses: CreateAddressRequest[];
  contacts: CreateContactRequest[];
  remarks?: string;
}

export interface UpdateTransportCompanyRequest extends CreateTransportCompanyRequest {
  transportCompanyStatus?: TransportCompanyStatus;
}

/** Full editable detail for the transport company setup form's edit mode. */
export interface TransportCompanyEditDetail extends CreateTransportCompanyRequest {
  id: string;
  transportCompanyStatus: TransportCompanyStatus;
}

/** Fully name-resolved, read-only transport company detail - everything the View page shows. */
export interface TransportCompanyViewDetail {
  id: string;
  organizationName: string;
  organizationCode: string;
  branchName: string | null;
  transportCompanyCode: string;
  transportCompanyName: string;
  gstin: string | null;
  addresses: AddressView[];
  contacts: ContactView[];
  transportCompanyStatus: TransportCompanyStatus;
  remarks: string | null;
  createdAt: string;
  updatedAt: string;
}

/** A transport company row for the list page / Vehicle Setup's Transporter picker - contactPerson/
 * phone/gstin are resolved server-side via a join against the linked supplier's primary contact
 * and GST tax registration. */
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
  createdAt: string;
}

export interface TransportCompanyListFilters {
  search?: string;
  organizationId?: string;
  branchId?: string;
  transportCompanyStatus?: TransportCompanyStatus;
  createdAtFrom?: string;
  createdAtTo?: string;
}

export type TransportCompanyListSortColumn = 'transportCompanyCode' | 'transportCompanyName' | 'organizationName' | 'phone' | 'transportCompanyStatus' | 'createdAt';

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
