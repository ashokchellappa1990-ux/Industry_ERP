export type SupplierStatus = 'active' | 'inactive';

export interface CreateBankAccountRequest {
  bankName: string;
  bankBranchName: string;
  accountHolderName: string;
  accountNumber: string;
  confirmAccountNumber: string;
  accountTypeId: string;
  ifscCode?: string;
  swiftCode?: string;
  micrCode?: string;
  bankAddress?: string;
  countryCode: string;
  currencyCode: string;
  accountPurposeId: string;
  isPrimaryAccount: boolean;
  remarks?: string;
}

export interface CreateAddressRequest {
  addressLine1: string;
  addressLine2?: string;
  countryCode: string;
  stateId: string;
  district?: string;
  city: string;
  postalCode?: string;
}

export interface CreateContactRequest {
  contactPerson: string;
  designation?: string;
  mobileNumber?: string;
  alternateMobileNumber?: string;
  email?: string;
  landlineNumber?: string;
}

export interface CreateTaxRegistrationRequest {
  taxTypeId: string;
  registrationNumber?: string;
  effectiveDate?: string;
  expiryDate?: string;
}

export interface CreateSupplierRequest {
  organizationId: string;
  /** Omitted = "Associated With: Whole Organization"; set = "Associated With: Specific Branch". */
  branchId?: string;
  supplierTypeId: string;
  entityNatureId?: string;
  supplierName: string;
  displayName?: string;
  supplierCode: string;
  businessDescription?: string;
  website?: string;
  addresses: CreateAddressRequest[];
  contacts: CreateContactRequest[];
  taxRegistrations: CreateTaxRegistrationRequest[];
  paymentTermsId?: string;
  creditPeriodDays?: number;
  currencyCode?: string;
  remarks?: string;
  bankAccounts: CreateBankAccountRequest[];
}

export interface UpdateSupplierRequest extends CreateSupplierRequest {
  supplierStatus?: SupplierStatus;
}

/** Full editable detail for the supplier setup form's edit mode. */
export interface SupplierEditDetail extends CreateSupplierRequest {
  id: string;
  supplierStatus: SupplierStatus;
  bankAccounts: (CreateBankAccountRequest & { id: string })[];
}

export interface BankAccountView {
  id: string;
  bankName: string;
  bankBranchName: string;
  accountHolderName: string;
  maskedAccountNumber: string;
  accountTypeName: string;
  ifscCode: string | null;
  swiftCode: string | null;
  micrCode: string | null;
  countryName: string;
  currencyCode: string;
  accountPurposeName: string;
  isPrimaryAccount: boolean;
  accountStatus: SupplierStatus;
}

export interface AddressView {
  addressLine1: string;
  addressLine2: string | null;
  countryName: string;
  stateName: string;
  district: string | null;
  city: string;
  postalCode: string | null;
  isPrimary: boolean;
}

export interface ContactView {
  contactPerson: string;
  designation: string | null;
  mobileNumber: string | null;
  alternateMobileNumber: string | null;
  email: string | null;
  landlineNumber: string | null;
  isPrimary: boolean;
}

export interface TaxRegistrationView {
  taxTypeName: string;
  registrationNumber: string | null;
  effectiveDate: string | null;
  expiryDate: string | null;
}

/** Fully name-resolved, read-only supplier detail - everything the View page shows. */
export interface SupplierViewDetail {
  id: string;
  organizationName: string;
  organizationCode: string;
  branchName: string | null;
  supplierTypeName: string;
  entityNatureName: string | null;
  supplierName: string;
  supplierCode: string;
  displayName: string | null;
  businessDescription: string | null;
  website: string | null;
  addresses: AddressView[];
  contacts: ContactView[];
  taxRegistrations: TaxRegistrationView[];
  paymentTermsName: string | null;
  creditPeriodDays: number | null;
  currencyCode: string | null;
  supplierStatus: SupplierStatus;
  remarks: string | null;
  bankAccounts: BankAccountView[];
  createdAt: string;
  updatedAt: string;
}

/** A supplier row for the supplier list page. */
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
  createdAt: string;
}

export interface SupplierListFilters {
  search?: string;
  organizationId?: string;
  branchId?: string;
  supplierTypeId?: string;
  /** Excludes the auto-created linked supplier every Transport Company master record owns - not a real material supplier. */
  excludeTransportLinked?: boolean;
  countryCode?: string;
  stateId?: string;
  supplierScope?: 'organization' | 'branch';
  supplierStatus?: SupplierStatus;
  createdAtFrom?: string;
  createdAtTo?: string;
}

export type SupplierListSortColumn = 'supplierCode' | 'supplierName' | 'organizationName' | 'supplierTypeName' | 'city' | 'supplierStatus' | 'createdAt';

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
