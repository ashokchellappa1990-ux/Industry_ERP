/** The small, fixed, system-defined set of control accounts seeded per organization - see
 * migrations 071/073. No Chart-of-Accounts admin UI yet (Masters > Chart of Accounts is read-only
 * by design), so this union is the only place new account codes can be introduced. */
export type AccountCode =
  | 'PURCHASE_GRN_CLEARING'
  | 'FREIGHT_EXPENSE'
  | 'OTHER_CHARGES_EXPENSE'
  | 'ROUND_OFF'
  | 'CGST_INPUT_CREDIT'
  | 'SGST_INPUT_CREDIT'
  | 'IGST_INPUT_CREDIT'
  | 'ACCOUNTS_PAYABLE_TRADE_CREDITORS';

// number follows a 3-level hierarchical Chart of Accounts numbering convention - Group (10000
// Assets / 20000 Liabilities / 30000 Expenses) -> Subgroup (e.g. 11000 Duties & Taxes) ->
// Account (e.g. 11100 CGST Input Credit) - purely a display/sort convention, never referenced by
// posting code (which always addresses an account by its symbolic AccountCode). The group and
// subgroup levels are derived from this same string in the frontend (first digit + "0000", first
// 2 digits + "000"), not stored as their own rows.
export const ACCOUNT_DEFINITIONS: Record<AccountCode, { name: string; type: 'ASSET' | 'LIABILITY' | 'EXPENSE'; number: string }> = {
  CGST_INPUT_CREDIT: { name: 'CGST Input Credit', type: 'ASSET', number: '11100' },
  SGST_INPUT_CREDIT: { name: 'SGST Input Credit', type: 'ASSET', number: '11200' },
  IGST_INPUT_CREDIT: { name: 'IGST Input Credit', type: 'ASSET', number: '11300' },
  ACCOUNTS_PAYABLE_TRADE_CREDITORS: { name: 'Accounts Payable - Trade Creditors', type: 'LIABILITY', number: '21100' },
  PURCHASE_GRN_CLEARING: { name: 'Purchase / GRN Clearing', type: 'EXPENSE', number: '31100' },
  FREIGHT_EXPENSE: { name: 'Freight Expense', type: 'EXPENSE', number: '31200' },
  OTHER_CHARGES_EXPENSE: { name: 'Other Charges Expense', type: 'EXPENSE', number: '31300' },
  ROUND_OFF: { name: 'Round Off', type: 'EXPENSE', number: '31400' },
};

export interface JournalEntryLineInput {
  accountCode: AccountCode;
  debitAmount: number;
  creditAmount: number;
  supplierId?: string | null;
  description?: string | null;
}

export interface JournalEntryHeaderInput {
  sourceModule: string;
  sourceReferenceId: string | null;
  referenceNo: string | null;
  narration: string | null;
  isReversal?: boolean;
  reversesJournalEntryId?: string | null;
}

export interface JournalEntryLineWithAccountCode {
  accountCode: AccountCode;
  debitAmount: number;
  creditAmount: number;
  supplierId: string | null;
  description: string | null;
}

export interface ChartOfAccountSummary {
  id: string;
  accountCode: AccountCode;
  accountNumber: string;
  accountName: string;
  accountType: 'ASSET' | 'LIABILITY' | 'EXPENSE';
  isSystemAccount: boolean;
  createdAt: Date;
}
