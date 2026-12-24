export interface Country {
  id: string;
  iso2: string;
  name: string;
  dialCode: string;
  defaultCurrencyCode: string | null;
  defaultTimezone: string | null;
}
