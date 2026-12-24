export type CustomerStatus = 'active' | 'inactive';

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

export interface CreateCustomerRequest {
  organizationId: string;
  /** Omitted = "Associated With: Whole Organization"; set = "Associated With: Specific Branch". */
  branchId?: string;
  customerTypeId: string;
  entityNatureId?: string;
  customerName: string;
  displayName?: string;
  customerCode: string;
  businessDescription?: string;
  website?: string;
  addresses: CreateAddressRequest[];
  contacts: CreateContactRequest[];
  taxRegistrations: CreateTaxRegistrationRequest[];
  paymentTermsId?: string;
  creditPeriodDays?: number;
  creditLimit?: number;
  currencyCode?: string;
  remarks?: string;
  bankAccounts: CreateBankAccountRequest[];
}

export interface UpdateCustomerRequest extends CreateCustomerRequest {
  customerStatus?: CustomerStatus;
}

/** Full editable detail for the customer setup form's edit mode. */
export interface CustomerEditDetail extends CreateCustomerRequest {
  id: string;
  customerStatus: CustomerStatus;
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
  accountStatus: CustomerStatus;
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

/** Fully name-resolved, read-only customer detail - everything the View page shows. */
export interface CustomerViewDetail {
  id: string;
  organizationName: string;
  organizationCode: string;
  branchName: string | null;
  customerTypeName: string;
  entityNatureName: string | null;
  customerName: string;
  customerCode: string;
  displayName: string | null;
  businessDescription: string | null;
  website: string | null;
  addresses: AddressView[];
  contacts: ContactView[];
  taxRegistrations: TaxRegistrationView[];
  paymentTermsName: string | null;
  creditPeriodDays: number | null;
  creditLimit: string | null;
  currencyCode: string | null;
  customerStatus: CustomerStatus;
  remarks: string | null;
  bankAccounts: BankAccountView[];
  createdAt: string;
  updatedAt: string;
}

/** A customer row for the customer list page. */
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
  createdAt: string;
}

export interface CustomerListFilters {
  search?: string;
  organizationId?: string;
  branchId?: string;
  customerTypeId?: string;
  countryCode?: string;
  stateId?: string;
  customerScope?: 'organization' | 'branch';
  customerStatus?: CustomerStatus;
  createdAtFrom?: string;
  createdAtTo?: string;
}

export type CustomerListSortColumn = 'customerCode' | 'customerName' | 'organizationName' | 'customerTypeName' | 'city' | 'customerStatus' | 'createdAt';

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
