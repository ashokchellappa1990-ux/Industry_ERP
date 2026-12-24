import type { BankAccountStatus } from '../models/supplier-bank-account.model';
import type { SupplierStatus } from '../models/supplier.model';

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

export interface CreateSupplierAddressInput {
  addressLine1: string;
  addressLine2?: string;
  countryCode: string;
  stateId: string;
  district?: string;
  city: string;
  postalCode?: string;
}

export interface CreateSupplierContactInput {
  contactPerson: string;
  designation?: string;
  mobileNumber?: string;
  alternateMobileNumber?: string;
  email?: string;
  landlineNumber?: string;
}

export interface CreateSupplierTaxRegistrationInput {
  taxTypeId: string;
  registrationNumber?: string;
  effectiveDate?: string;
  expiryDate?: string;
}

export interface CreateSupplierInput {
  organizationId: string;
  /** Omitted/undefined = "Associated With: Whole Organization"; set = "Associated With: Specific Branch". */
  branchId?: string;
  supplierTypeId: string;
  /** The supplier's legal constitution (Individual, Company, Trust, ...) - optional, used only to
   * cross-check against the holder category encoded in a declared PAN. */
  entityNatureId?: string;
  supplierName: string;
  displayName?: string;
  supplierCode: string;
  businessDescription?: string;
  website?: string;
  addresses: CreateSupplierAddressInput[];
  contacts: CreateSupplierContactInput[];
  taxRegistrations: CreateSupplierTaxRegistrationInput[];
  paymentTermsId?: string;
  creditPeriodDays?: number;
  currencyCode?: string;
  remarks?: string;
  bankAccounts: CreateBankAccountInput[];
}

export interface UpdateSupplierInput extends CreateSupplierInput {
  supplierStatus?: SupplierStatus;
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

export interface SupplierAddressView {
  addressLine1: string;
  addressLine2: string | null;
  countryName: string;
  stateName: string;
  district: string | null;
  city: string;
  postalCode: string | null;
  isPrimary: boolean;
}

export interface SupplierContactView {
  contactPerson: string;
  designation: string | null;
  mobileNumber: string | null;
  alternateMobileNumber: string | null;
  email: string | null;
  landlineNumber: string | null;
  isPrimary: boolean;
}

export interface SupplierTaxRegistrationView {
  taxTypeName: string;
  registrationNumber: string | null;
  effectiveDate: string | null;
  expiryDate: string | null;
}

/** Fully name-resolved supplier detail for read-only viewing. */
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
  addresses: SupplierAddressView[];
  contacts: SupplierContactView[];
  taxRegistrations: SupplierTaxRegistrationView[];
  paymentTermsName: string | null;
  creditPeriodDays: number | null;
  currencyCode: string | null;
  supplierStatus: SupplierStatus;
  remarks: string | null;
  bankAccounts: BankAccountView[];
  createdAt: Date;
  updatedAt: Date;
}

/** Full editable detail for pre-filling the Add/Edit Supplier form. */
export interface SupplierEditDetail extends CreateSupplierInput {
  id: string;
  supplierStatus: SupplierStatus;
  bankAccounts: (CreateBankAccountInput & { id: string })[];
}
