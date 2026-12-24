export type BankAccountStatus = 'active' | 'inactive';

export interface CustomerBankAccount {
  id: string;
  customerId: string;
  bankName: string;
  bankBranchName: string;
  accountHolderName: string;
  accountNumber: string;
  accountNumberLast4: string;
  accountTypeId: string;
  ifscCode: string | null;
  swiftCode: string | null;
  micrCode: string | null;
  bankAddress: string | null;
  countryCode: string;
  currencyCode: string;
  accountPurposeId: string;
  isPrimaryAccount: boolean;
  accountStatus: BankAccountStatus;
  remarks: string | null;
  createdAt: Date;
  updatedAt: Date;
}

/** Bank account with its account number masked to the last 4 digits - what list/view screens
 * show by default. Only a dedicated reveal endpoint returns the full accountNumber. */
export interface CustomerBankAccountMasked extends Omit<CustomerBankAccount, 'accountNumber'> {
  maskedAccountNumber: string;
  accountTypeName: string;
  accountPurposeName: string;
  countryName: string;
}
