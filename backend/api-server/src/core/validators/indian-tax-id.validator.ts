// Pure, framework-free validation primitives for Indian GSTIN, PAN and TAN identifiers. Callers
// (service layers, Zod refinements) build their own field-scoped error messages from these -
// this module never throws and knows nothing about ValidationError or request shapes, so it can
// be unit-tested in isolation and reused anywhere a GSTIN/PAN/TAN needs checking.

export const GSTIN_PATTERN = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/;
export const PAN_PATTERN = /^[A-Z]{5}[0-9]{4}[A-Z]$/;
export const TAN_PATTERN = /^[A-Z]{4}[0-9]{5}[A-Z]$/;

/** Trims and uppercases a tax identifier exactly as every GSTIN/PAN/TAN must be stored. */
export function normalizeIndianTaxId(value: string): string {
  return value.trim().toUpperCase();
}

const GSTIN_CHECKSUM_ALPHABET = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ';

/**
 * Computes the 15th (check) character of a GSTIN from its first 14 characters, per the published
 * GSTIN check-digit scheme (a base-36 Luhn-style algorithm, alternating factors 2/1 from the
 * rightmost character). This is a well-documented public algorithm, replicated here rather than
 * called out to a verification service - there is no live GSTN API access in this environment, so
 * this catches transcription errors (the actual purpose of a check digit) but is not itself proof
 * that a GSTIN is registered with GSTN.
 */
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

// The fourth character of a PAN encodes the holder's legal category, per the Income Tax
// Department's PAN structure. Used both to validate the PAN pattern precisely (not just "any
// letter") and to compare against a separately-declared "Nature of Entity".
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

/** Returns the PAN's holder-category letter, or null if the PAN isn't structurally valid or uses
 * a category letter outside the known set (which also makes it structurally invalid). */
export function getPanHolderCategoryCode(pan: string): string | null {
  if (!PAN_PATTERN.test(pan)) return null;
  const categoryChar = pan[3];
  return categoryChar in PAN_HOLDER_CATEGORIES ? categoryChar : null;
}

export interface IndianTaxIdFieldError {
  field: string;
  message: string;
}

export interface CheckIndianTaxIdInput {
  /** The TAX_TYPE master's own code - only 'IN-GST' / 'IN-PAN' / 'IN-TAN' trigger these rules;
   * every other tax type (VAT, EIN, ...) is a no-op here and keeps using the generic
   * length/required checks the caller already applies. */
  masterCode: string;
  label: string;
  /** Already trimmed and uppercased. */
  value: string;
  field: string;
  /** The normalized registration number of this same request's own IN-PAN entry, if any -
   * required to cross-check a GSTIN's embedded PAN (characters 3-12) against it. */
  siblingPan: string | null;
  /** The full set of valid two-digit GST jurisdiction codes, as configured in the
   * GST_STATE_CODE master. */
  validGstStateCodes: ReadonlySet<string>;
}

export interface CheckIndianTaxIdResult {
  errors: IndianTaxIdFieldError[];
  /** Populated only for a structurally valid IN-PAN entry - the caller uses this to compare
   * against a separately-declared Nature of Entity. */
  panHolderCategoryCode: string | null;
}

/**
 * Applies the Indian GSTIN/PAN/TAN-specific structural, checksum and cross-field rules on top of
 * whatever generic (length/required/expiry) checks the caller already runs for every tax type.
 * Pure and framework-free: the caller is responsible for loading `validGstStateCodes` and
 * `siblingPan` from the database/request, and for turning `errors` into whatever exception type
 * its module throws.
 */
export function checkIndianTaxId(input: CheckIndianTaxIdInput): CheckIndianTaxIdResult {
  const errors: IndianTaxIdFieldError[] = [];
  let panHolderCategoryCode: string | null = null;
  const { masterCode, label, value, field } = input;

  if (masterCode === 'IN-GST') {
    if (value.length !== 15) {
      errors.push({ field, message: `${label} must be exactly 15 characters long` });
    } else if (!GSTIN_PATTERN.test(value)) {
      errors.push({ field, message: `${label} format is invalid` });
    } else {
      if (!input.validGstStateCodes.has(gstinStateCode(value))) {
        errors.push({ field, message: `${label} does not start with a recognized GST state code` });
      }
      if (!isGstinChecksumValid(value)) {
        errors.push({ field, message: `${label} checksum digit is invalid - please re-check the number` });
      }
      const embeddedPan = extractPanFromGstin(value);
      if (!PAN_PATTERN.test(embeddedPan)) {
        errors.push({ field, message: `${label} does not contain a valid PAN in characters 3-12` });
      } else if (input.siblingPan && embeddedPan !== input.siblingPan) {
        errors.push({ field, message: `${label}'s embedded PAN (characters 3-12) does not match the PAN entered separately` });
      }
    }
  }

  if (masterCode === 'IN-PAN') {
    if (value.length !== 10) {
      errors.push({ field, message: `${label} must be exactly 10 characters long` });
    } else if (!PAN_PATTERN.test(value)) {
      errors.push({ field, message: `${label} format is invalid` });
    } else {
      panHolderCategoryCode = getPanHolderCategoryCode(value);
      if (!panHolderCategoryCode) {
        errors.push({ field, message: `${label} uses an unrecognized holder category as its 4th character` });
      }
    }
  }

  if (masterCode === 'IN-TAN') {
    if (value.length !== 10) {
      errors.push({ field, message: `${label} must be exactly 10 characters long` });
    } else if (!TAN_PATTERN.test(value)) {
      errors.push({ field, message: `${label} format is invalid` });
    }
  }

  return { errors, panHolderCategoryCode };
}
