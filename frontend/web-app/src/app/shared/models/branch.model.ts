export type BranchStatus = 'active' | 'inactive';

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
  postalCode: string;
  latitude?: number;
  longitude?: number;
}

export interface CreateContactRequest {
  contactPerson: string;
  designation?: string;
  mobileNumber: string;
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

export interface CreateBranchRequest {
  organizationId: string;
  branchEntityTypeId: string;
  entityNatureId?: string;
  parentBranchId?: string;
  branchName: string;
  branchCode: string;
  displayName?: string;
  branchDescription?: string;
  effectiveFrom: string;
  effectiveTo?: string;
  addresses: CreateAddressRequest[];
  contacts: CreateContactRequest[];
  taxRegistrations: CreateTaxRegistrationRequest[];
  isPrimaryBranch: boolean;
  remarks?: string;
  bankAccounts: CreateBankAccountRequest[];
}

export interface UpdateBranchRequest extends CreateBranchRequest {
  branchStatus?: BranchStatus;
}

/** Full editable detail for the branch setup form's edit mode. */
export interface BranchEditDetail extends CreateBranchRequest {
  id: string;
  branchStatus: BranchStatus;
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
  accountStatus: BranchStatus;
}

export interface AddressView {
  addressLine1: string;
  addressLine2: string | null;
  countryName: string;
  stateName: string;
  district: string | null;
  city: string;
  postalCode: string;
  latitude: number | null;
  longitude: number | null;
  isPrimary: boolean;
}

export interface ContactView {
  contactPerson: string;
  designation: string | null;
  mobileNumber: string;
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

/** Fully name-resolved, read-only branch detail - everything the View page shows. */
export interface BranchViewDetail {
  id: string;
  organizationName: string;
  organizationCode: string;
  branchEntityTypeName: string;
  entityNatureName: string | null;
  parentBranchName: string | null;
  branchName: string;
  branchCode: string;
  displayName: string | null;
  branchDescription: string | null;
  effectiveFrom: string;
  effectiveTo: string | null;
  addresses: AddressView[];
  contacts: ContactView[];
  taxRegistrations: TaxRegistrationView[];
  isPrimaryBranch: boolean;
  branchStatus: BranchStatus;
  remarks: string | null;
  bankAccounts: BankAccountView[];
  createdAt: string;
  updatedAt: string;
}

/** A branch row for the branch list page. */
export interface BranchListItem {
  id: string;
  branchCode: string;
  branchName: string;
  displayName: string | null;
  organizationId: string;
  organizationName: string;
  organizationCode: string;
  branchEntityTypeName: string;
  countryName: string;
  stateName: string;
  district: string | null;
  city: string;
  contactPerson: string;
  mobileNumber: string;
  isPrimaryBranch: boolean;
  branchStatus: BranchStatus;
  createdAt: string;
}

export interface BranchListFilters {
  search?: string;
  organizationId?: string;
  branchEntityTypeId?: string;
  countryCode?: string;
  stateId?: string;
  district?: string;
  branchStatus?: BranchStatus;
  isPrimaryBranch?: boolean;
  createdAtFrom?: string;
  createdAtTo?: string;
}

export type BranchListSortColumn = 'branchCode' | 'branchName' | 'organizationName' | 'branchEntityTypeName' | 'city' | 'branchStatus' | 'createdAt';

export interface BranchListQuery {
  filters: BranchListFilters;
  sortColumn: BranchListSortColumn;
  sortDirection: 'asc' | 'desc';
  page: number;
  pageSize: number;
}

export interface BranchListResult {
  items: BranchListItem[];
  totalCount: number;
}

export interface BranchSummaryCounts {
  total: number;
  active: number;
  inactive: number;
}

export interface ParentBranchOption {
  id: string;
  branchName: string;
  branchCode: string;
}
