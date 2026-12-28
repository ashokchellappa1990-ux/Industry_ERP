export type ChartOfAccountType = 'ASSET' | 'LIABILITY' | 'EXPENSE';

export interface ChartOfAccountSummary {
  id: string;
  accountCode: string;
  accountNumber: string;
  accountName: string;
  accountType: ChartOfAccountType;
  isSystemAccount: boolean;
  createdAt: string;
}
