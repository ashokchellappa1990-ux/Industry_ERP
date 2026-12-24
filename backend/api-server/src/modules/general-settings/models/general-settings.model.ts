/** An organization's live default display/formatting preferences - currency, number format and
 * qty/value decimal places. One row per organization, lazily get-or-created (see
 * general-settings.service.ts), distinct from organizations.base_currency_code/number_format
 * (set once during Organization Setup). */
export interface GeneralSettings {
  id: string;
  organizationId: string;
  defaultCurrencyMasterId: string;
  currencyCode: string;
  currencyName: string;
  currencySymbol: string | null;
  numberFormatId: string;
  numberFormatCode: string;
  numberFormatSample: string;
  qtyDecimalPlaces: number;
  valueDecimalPlaces: number;
  createdAt: Date;
  updatedAt: Date;
}
