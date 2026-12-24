import type { BankAccountStatus } from '../models/branch-bank-account.model';
import type { BranchStatus } from '../models/branch.model';

export interface CreateBankAccountInput {
  bankName: string;
  bankBranchName: string;
  accountHolderName: string;
  accountNumber: string;
  accountTypeId: string;
  ifscCode?: string;
  swiftCode?: string;
  micrCode?: string;
  bankAddress?: string;
  countryCode: string;
  currencyCode: string;
  accountPurposeId: string;
  isPrimaryAccount: boolean;
  accountStatus?: BankAccountStatus;
  remarks?: string;
}

export interface CreateBranchAddressInput {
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

export interface CreateBranchContactInput {
  contactPerson: string;
  designation?: string;
  mobileNumber: string;
  alternateMobileNumber?: string;
  email?: string;
  landlineNumber?: string;
}

export interface CreateBranchTaxRegistrationInput {
  taxTypeId: string;
  registrationNumber?: string;
  effectiveDate?: string;
  expiryDate?: string;
}

export interface CreateBranchInput {
  organizationId: string;
  branchEntityTypeId: string;
  /** References a common_masters ENTITY_NATURE row - used to cross-check a declared PAN's holder
   * category against the branch's own legal nature of entity. */
  entityNatureId?: string;
  parentBranchId?: string;
  branchName: string;
  branchCode: string;
  displayName?: string;
  branchDescription?: string;
  effectiveFrom: string;
  effectiveTo?: string;
  addresses: CreateBranchAddressInput[];
  contacts: CreateBranchContactInput[];
  taxRegistrations: CreateBranchTaxRegistrationInput[];
  isPrimaryBranch: boolean;
  remarks?: string;
  bankAccounts: CreateBankAccountInput[];
}

export interface UpdateBranchInput extends CreateBranchInput {
  branchStatus?: BranchStatus;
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
  accountStatus: BankAccountStatus;
}

export interface BranchAddressView {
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

export interface BranchContactView {
  contactPerson: string;
  designation: string | null;
  mobileNumber: string;
  alternateMobileNumber: string | null;
  email: string | null;
  landlineNumber: string | null;
  isPrimary: boolean;
}

export interface BranchTaxRegistrationView {
  taxTypeName: string;
  registrationNumber: string | null;
  effectiveDate: string | null;
  expiryDate: string | null;
}

/** Fully name-resolved branch detail for read-only viewing. */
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
  addresses: BranchAddressView[];
  contacts: BranchContactView[];
  taxRegistrations: BranchTaxRegistrationView[];
  isPrimaryBranch: boolean;
  branchStatus: BranchStatus;
  remarks: string | null;
  bankAccounts: BankAccountView[];
  createdAt: Date;
  updatedAt: Date;
}

/** Full editable detail for pre-filling the Add/Edit Branch form. */
export interface BranchEditDetail extends CreateBranchInput {
  id: string;
  branchStatus: BranchStatus;
  bankAccounts: (CreateBankAccountInput & { id: string })[];
}
