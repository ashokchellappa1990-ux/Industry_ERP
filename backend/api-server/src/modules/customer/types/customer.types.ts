import type { BankAccountStatus } from '../models/customer-bank-account.model';
import type { CustomerStatus } from '../models/customer.model';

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

export interface CreateCustomerAddressInput {
  addressLine1: string;
  addressLine2?: string;
  countryCode: string;
  stateId: string;
  district?: string;
  city: string;
  postalCode?: string;
}

export interface CreateCustomerContactInput {
  contactPerson: string;
  designation?: string;
  mobileNumber?: string;
  alternateMobileNumber?: string;
  email?: string;
  landlineNumber?: string;
}

export interface CreateCustomerTaxRegistrationInput {
  taxTypeId: string;
  registrationNumber?: string;
  effectiveDate?: string;
  expiryDate?: string;
}

export interface CreateCustomerInput {
  organizationId: string;
  /** Omitted/undefined = "Associated With: Whole Organization"; set = "Associated With: Specific Branch". */
  branchId?: string;
  customerTypeId: string;
  /** References a common_masters ENTITY_NATURE row - used to cross-check a declared PAN's holder
   * category against the customer's own legal nature of entity. */
  entityNatureId?: string;
  customerName: string;
  displayName?: string;
  customerCode: string;
  businessDescription?: string;
  website?: string;
  addresses: CreateCustomerAddressInput[];
  contacts: CreateCustomerContactInput[];
  taxRegistrations: CreateCustomerTaxRegistrationInput[];
  paymentTermsId?: string;
  creditPeriodDays?: number;
  creditLimit?: number;
  currencyCode?: string;
  remarks?: string;
  bankAccounts: CreateBankAccountInput[];
}

export interface UpdateCustomerInput extends CreateCustomerInput {
  customerStatus?: CustomerStatus;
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

export interface CustomerAddressView {
  addressLine1: string;
  addressLine2: string | null;
  countryName: string;
  stateName: string;
  district: string | null;
  city: string;
  postalCode: string | null;
  isPrimary: boolean;
}

export interface CustomerContactView {
  contactPerson: string;
  designation: string | null;
  mobileNumber: string | null;
  alternateMobileNumber: string | null;
  email: string | null;
  landlineNumber: string | null;
  isPrimary: boolean;
}

export interface CustomerTaxRegistrationView {
  taxTypeName: string;
  registrationNumber: string | null;
  effectiveDate: string | null;
  expiryDate: string | null;
}

/** Fully name-resolved customer detail for read-only viewing. */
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
  addresses: CustomerAddressView[];
  contacts: CustomerContactView[];
  taxRegistrations: CustomerTaxRegistrationView[];
  paymentTermsName: string | null;
  creditPeriodDays: number | null;
  creditLimit: string | null;
  currencyCode: string | null;
  customerStatus: CustomerStatus;
  remarks: string | null;
  bankAccounts: BankAccountView[];
  createdAt: Date;
  updatedAt: Date;
}

/** Full editable detail for pre-filling the Add/Edit Customer form. */
export interface CustomerEditDetail extends CreateCustomerInput {
  id: string;
  customerStatus: CustomerStatus;
  bankAccounts: (CreateBankAccountInput & { id: string })[];
}
