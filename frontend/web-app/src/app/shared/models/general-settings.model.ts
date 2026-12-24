/** An organization's live default display/formatting preferences - currency, number format and
 * qty/value decimal places. Distinct from the one-time Org Setup currency/number-format choices. */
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
  createdAt: string;
  updatedAt: string;
}

export interface UpdateGeneralSettingsRequest {
  organizationId: string;
  defaultCurrencyMasterId: string;
  numberFormatId: string;
  qtyDecimalPlaces: number;
  valueDecimalPlaces: number;
}
