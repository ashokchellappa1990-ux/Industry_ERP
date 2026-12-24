// UX-only mirror of backend/api-server/src/core/validators/indian-tax-id.validator.ts. This never
// replaces backend validation - the backend independently re-checks every rule below on save - it
// only lets the user catch mistakes before submitting instead of waiting for a server round-trip.

export const GSTIN_PATTERN = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/;
export const PAN_PATTERN = /^[A-Z]{5}[0-9]{4}[A-Z]$/;
export const TAN_PATTERN = /^[A-Z]{4}[0-9]{5}[A-Z]$/;

export function normalizeIndianTaxId(value: string): string {
  return value.trim().toUpperCase();
}

const GSTIN_CHECKSUM_ALPHABET = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ';

export function computeGstinChecksumChar(first14Chars: string): string {
  const mod = GSTIN_CHECKSUM_ALPHABET.length;
  let factor = 2;
  let sum = 0;

  for (let i = first14Chars.length - 1; i >= 0; i -= 1) {
    const codePoint = GSTIN_CHECKSUM_ALPHABET.indexOf(first14Chars[i]);
    let digit = factor * codePoint;
    digit = Math.floor(digit / mod) + (digit % mod);
    sum += digit;
    factor = factor === 2 ? 1 : 2;
  }

  const checkCodePoint = (mod - (sum % mod)) % mod;
  return GSTIN_CHECKSUM_ALPHABET[checkCodePoint];
}

export function isGstinChecksumValid(gstin: string): boolean {
  return gstin.length === 15 && computeGstinChecksumChar(gstin.slice(0, 14)) === gstin[14];
}

/** Characters 3-12 (1-indexed) of a GSTIN are the PAN of the entity it was issued to. */
export function extractPanFromGstin(gstin: string): string {
  return gstin.slice(2, 12);
}

export function gstinStateCode(gstin: string): string {
  return gstin.slice(0, 2);
}

export const PAN_HOLDER_CATEGORIES: Record<string, string> = {
  A: 'Association of Persons (AOP)',
  B: 'Body of Individuals (BOI)',
  C: 'Company',
  F: 'Firm',
  G: 'Government',
  H: 'Hindu Undivided Family (HUF)',
  J: 'Artificial Juridical Person',
  L: 'Local Authority',
  P: 'Individual',
  T: 'Trust (AOP)',
};

export function getPanHolderCategoryCode(pan: string): string | null {
  if (!PAN_PATTERN.test(pan)) return null;
  const categoryChar = pan[3];
  return categoryChar in PAN_HOLDER_CATEGORIES ? categoryChar : null;
}

export interface CheckIndianTaxIdInput {
  /** The TAX_TYPE master's own code - only 'IN-GST' / 'IN-PAN' / 'IN-TAN' trigger these rules. */
  masterCode: string;
  label: string;
  /** Already trimmed and uppercased. */
  value: string;
  /** The normalized registration number of this same form's own IN-PAN entry, if any. */
  siblingPan: string | null;
  validGstStateCodes: ReadonlySet<string>;
}

/** Returns the first failing rule's message, or null if the value passes every applicable rule. */
export function checkIndianTaxId(input: CheckIndianTaxIdInput): string | null {
  const { masterCode, label, value, siblingPan, validGstStateCodes } = input;

  if (masterCode === 'IN-GST') {
    if (value.length !== 15) return `${label} must be exactly 15 characters long`;
    if (!GSTIN_PATTERN.test(value)) return `${label} format is invalid`;
    if (!validGstStateCodes.has(gstinStateCode(value))) return `${label} does not start with a recognized GST state code`;
    if (!isGstinChecksumValid(value)) return `${label} checksum digit is invalid - please re-check the number`;
    const embeddedPan = extractPanFromGstin(value);
    if (!PAN_PATTERN.test(embeddedPan)) return `${label} does not contain a valid PAN in characters 3-12`;
    if (siblingPan && embeddedPan !== siblingPan) return `${label}'s embedded PAN (characters 3-12) does not match the PAN entered separately`;
    return null;
  }

  if (masterCode === 'IN-PAN') {
    if (value.length !== 10) return `${label} must be exactly 10 characters long`;
    if (!PAN_PATTERN.test(value)) return `${label} format is invalid`;
    if (!getPanHolderCategoryCode(value)) return `${label} uses an unrecognized holder category as its 4th character`;
    return null;
  }

  if (masterCode === 'IN-TAN') {
    if (value.length !== 10) return `${label} must be exactly 10 characters long`;
    if (!TAN_PATTERN.test(value)) return `${label} format is invalid`;
    return null;
  }

  return null;
}
