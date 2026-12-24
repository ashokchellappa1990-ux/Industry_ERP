/** Which single year/month token (if any) is inserted into the generated reference number,
 * between the prefix and the zero-padded sequence number. */
export type YearMonthFormat = 'NONE' | 'MONTH' | 'MONTH_YEAR' | 'CALENDAR_YEAR' | 'FINANCIAL_YEAR';

/** How often the sequence number resets back to 1 - independent of yearMonthFormat, so the
 * displayed token and the reset cadence do not have to match. */
export type ResetFrequency = 'NEVER' | 'MONTHLY' | 'CALENDAR_YEAR' | 'FINANCIAL_YEAR';

/** One row per (organization, transaction type) - prefix/format configuration driving
 * auto-generated reference numbers (e.g. Vehicle Gate Entry's Gate Entry No). `nextNumber`/
 * `currentResetPeriod` are maintained only by document creation, never edited directly. */
export interface RefNumberSetting {
  id: string;
  organizationId: string;
  transactionCode: string;
  transactionName: string;
  prefix: string;
  separator: string;
  yearMonthFormat: YearMonthFormat;
  resetFrequency: ResetFrequency;
  numberWidth: number;
  currentResetPeriod: string | null;
  nextNumber: number;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface UpdateRefNumberSettingRequest {
  organizationId: string;
  prefix: string;
  separator: string;
  yearMonthFormat: YearMonthFormat;
  resetFrequency: ResetFrequency;
  numberWidth: number;
  isActive: boolean;
}
