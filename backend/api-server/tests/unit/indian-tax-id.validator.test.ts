import {
  checkIndianTaxId,
  computeGstinChecksumChar,
  extractPanFromGstin,
  getPanHolderCategoryCode,
  GSTIN_PATTERN,
  gstinStateCode,
  isGstinChecksumValid,
  normalizeIndianTaxId,
  PAN_PATTERN,
  TAN_PATTERN,
} from '../../src/core/validators/indian-tax-id.validator';

const GST_STATE_CODES = new Set(['27', '29', '32', '33', '36', '37']);

// A syntactically valid 14-character GSTIN prefix: state code 33 (Tamil Nadu), embedded PAN
// ABCDE1234F (holder category F = Firm), entity code 1, fixed Z. The 15th (check) character is
// computed below rather than hand-typed, so these fixtures are self-consistent regardless of
// whether a hand-copied "real" GSTIN would have matched the algorithm.
const VALID_GSTIN_PREFIX = '33ABCDE1234F1Z';
const VALID_GSTIN = VALID_GSTIN_PREFIX + computeGstinChecksumChar(VALID_GSTIN_PREFIX);

describe('normalizeIndianTaxId', () => {
  it('trims surrounding whitespace and uppercases', () => {
    expect(normalizeIndianTaxId('  29aaapl2356q1z5  ')).toBe('29AAAPL2356Q1Z5');
  });
});

describe('GSTIN structural pattern', () => {
  it('accepts a well-formed GSTIN', () => {
    expect(GSTIN_PATTERN.test(VALID_GSTIN)).toBe(true);
  });

  it('rejects a GSTIN shorter than 15 characters', () => {
    expect(GSTIN_PATTERN.test(VALID_GSTIN.slice(0, 14))).toBe(false);
  });

  it('rejects a GSTIN longer than 15 characters', () => {
    expect(GSTIN_PATTERN.test(VALID_GSTIN + 'A')).toBe(false);
  });

  it('rejects a non-digit state code', () => {
    expect(GSTIN_PATTERN.test('AAABCDE1234F1Z' + computeGstinChecksumChar('AAABCDE1234F1Z'))).toBe(false);
  });

  it('rejects when character 14 is not Z', () => {
    const malformed = '33ABCDE1234F1A';
    expect(GSTIN_PATTERN.test(malformed + computeGstinChecksumChar(malformed))).toBe(false);
  });

  it('rejects lowercase input (normalization must happen first)', () => {
    expect(GSTIN_PATTERN.test(VALID_GSTIN.toLowerCase())).toBe(false);
  });
});

describe('GSTIN checksum', () => {
  it('validates a correctly computed checksum', () => {
    expect(isGstinChecksumValid(VALID_GSTIN)).toBe(true);
  });

  it('rejects a GSTIN with a corrupted checksum character', () => {
    const wrongChecksum = VALID_GSTIN_PREFIX + (VALID_GSTIN[14] === '0' ? '1' : '0');
    expect(isGstinChecksumValid(wrongChecksum)).toBe(false);
  });

  it('rejects a single-character transcription error in the body', () => {
    const corrupted = '33ABCDE1234F2Z' + VALID_GSTIN[14];
    expect(isGstinChecksumValid(corrupted)).toBe(false);
  });

  it('rejects a GSTIN that is not 15 characters long', () => {
    expect(isGstinChecksumValid(VALID_GSTIN_PREFIX)).toBe(false);
  });
});

describe('extractPanFromGstin / gstinStateCode', () => {
  it('extracts the embedded PAN from characters 3-12', () => {
    expect(extractPanFromGstin(VALID_GSTIN)).toBe('ABCDE1234F');
  });

  it('extracts the two-character state code', () => {
    expect(gstinStateCode(VALID_GSTIN)).toBe('33');
  });
});

describe('PAN structural pattern', () => {
  it('accepts a well-formed PAN', () => {
    expect(PAN_PATTERN.test('ABCDE1234F')).toBe(true);
  });

  it('rejects a PAN shorter than 10 characters', () => {
    expect(PAN_PATTERN.test('ABCDE123F')).toBe(false);
  });

  it('rejects a PAN longer than 10 characters', () => {
    expect(PAN_PATTERN.test('ABCDE1234FF')).toBe(false);
  });

  it('rejects digits in the letter positions', () => {
    expect(PAN_PATTERN.test('ABC1E1234F')).toBe(false);
  });

  it('rejects letters in the digit positions', () => {
    expect(PAN_PATTERN.test('ABCDE123AF')).toBe(false);
  });

  it('rejects lowercase input', () => {
    expect(PAN_PATTERN.test('abcde1234f')).toBe(false);
  });
});

describe('getPanHolderCategoryCode', () => {
  it.each([
    ['ABCPE1234F', 'P', 'Individual'],
    ['ABCCE1234F', 'C', 'Company'],
    ['ABCHE1234F', 'H', 'Hindu Undivided Family (HUF)'],
    ['ABCFE1234F', 'F', 'Firm'],
    ['ABCTE1234F', 'T', 'Trust (AOP)'],
  ])('reads category %s from %s', (pan, expectedCode) => {
    expect(getPanHolderCategoryCode(pan)).toBe(expectedCode);
  });

  it('returns null for a PAN using an unrecognized category letter', () => {
    // "X" is not one of the ten PAN holder category letters.
    expect(getPanHolderCategoryCode('ABCXE1234F')).toBeNull();
  });

  it('returns null for a structurally invalid PAN', () => {
    expect(getPanHolderCategoryCode('NOTAPAN')).toBeNull();
  });
});

describe('checkIndianTaxId - GSTIN', () => {
  const baseInput = { masterCode: 'IN-GST', label: 'GSTIN', field: 'taxRegistrations.0.registrationNumber', siblingPan: null, validGstStateCodes: GST_STATE_CODES };

  it('accepts a valid GSTIN with no sibling PAN declared', () => {
    const result = checkIndianTaxId({ ...baseInput, value: VALID_GSTIN });
    expect(result.errors).toEqual([]);
  });

  it('accepts a valid GSTIN whose embedded PAN matches the sibling PAN', () => {
    const result = checkIndianTaxId({ ...baseInput, value: VALID_GSTIN, siblingPan: 'ABCDE1234F' });
    expect(result.errors).toEqual([]);
  });

  it('rejects a GSTIN whose embedded PAN does not match the separately entered PAN', () => {
    const result = checkIndianTaxId({ ...baseInput, value: VALID_GSTIN, siblingPan: 'ZZZZZ9999Z' });
    expect(result.errors).toHaveLength(1);
    expect(result.errors[0].message).toMatch(/does not match the PAN entered separately/);
  });

  it('rejects an unrecognized GST state code even when the rest of the structure is valid', () => {
    const prefix = '99ABCDE1234F1Z';
    const gstin = prefix + computeGstinChecksumChar(prefix);
    const result = checkIndianTaxId({ ...baseInput, value: gstin });
    expect(result.errors.some((e) => /GST state code/.test(e.message))).toBe(true);
  });

  it('rejects a GSTIN with an invalid checksum', () => {
    const wrong = VALID_GSTIN_PREFIX + (VALID_GSTIN[14] === '0' ? '1' : '0');
    const result = checkIndianTaxId({ ...baseInput, value: wrong });
    expect(result.errors.some((e) => /checksum/.test(e.message))).toBe(true);
  });

  it('rejects a GSTIN of the wrong length before attempting any other check', () => {
    const result = checkIndianTaxId({ ...baseInput, value: VALID_GSTIN.slice(0, 14) });
    expect(result.errors).toEqual([{ field: baseInput.field, message: 'GSTIN must be exactly 15 characters long' }]);
  });
});

describe('checkIndianTaxId - PAN', () => {
  const baseInput = {
    masterCode: 'IN-PAN',
    label: 'PAN Number',
    field: 'taxRegistrations.1.registrationNumber',
    siblingPan: null,
    validGstStateCodes: GST_STATE_CODES,
  };

  it('accepts a valid PAN and reports its holder category', () => {
    const result = checkIndianTaxId({ ...baseInput, value: 'ABCPE1234F' });
    expect(result.errors).toEqual([]);
    expect(result.panHolderCategoryCode).toBe('P');
  });

  it('rejects a PAN with an unrecognized holder-category letter', () => {
    const result = checkIndianTaxId({ ...baseInput, value: 'ABCXE1234F' });
    expect(result.errors.some((e) => /holder category/.test(e.message))).toBe(true);
    expect(result.panHolderCategoryCode).toBeNull();
  });

  it('rejects a PAN of the wrong length', () => {
    const result = checkIndianTaxId({ ...baseInput, value: 'ABCPE123F' });
    expect(result.errors).toEqual([{ field: baseInput.field, message: 'PAN Number must be exactly 10 characters long' }]);
  });
});

describe('checkIndianTaxId - TAN', () => {
  const baseInput = {
    masterCode: 'IN-TAN',
    label: 'TAN Number',
    field: 'taxRegistrations.2.registrationNumber',
    siblingPan: null,
    validGstStateCodes: GST_STATE_CODES,
  };

  it('accepts a valid TAN', () => {
    expect(checkIndianTaxId({ ...baseInput, value: 'ABCD12345E' }).errors).toEqual([]);
  });

  it('rejects a malformed TAN', () => {
    const result = checkIndianTaxId({ ...baseInput, value: 'ABCD1234EE' });
    expect(result.errors).toEqual([{ field: baseInput.field, message: 'TAN Number format is invalid' }]);
  });
});

describe('checkIndianTaxId - other tax types are a no-op', () => {
  it('reports no errors and no category for a non-Indian tax type regardless of value', () => {
    const result = checkIndianTaxId({
      masterCode: 'GB-VAT',
      label: 'VAT Registration Number',
      field: 'taxRegistrations.0.registrationNumber',
      value: 'NOT-A-REAL-GSTIN-OR-PAN',
      siblingPan: null,
      validGstStateCodes: GST_STATE_CODES,
    });
    expect(result).toEqual({ errors: [], panHolderCategoryCode: null });
  });
});

describe('TAN structural pattern', () => {
  it('accepts a well-formed TAN', () => {
    expect(TAN_PATTERN.test('ABCD12345E')).toBe(true);
  });

  it('rejects a TAN shorter than 10 characters', () => {
    expect(TAN_PATTERN.test('ABCD1234E')).toBe(false);
  });

  it('rejects a TAN with digits in the leading letter block', () => {
    expect(TAN_PATTERN.test('ABC112345E')).toBe(false);
  });

  it('rejects a TAN with a letter in the digit block', () => {
    expect(TAN_PATTERN.test('ABCD1234AE')).toBe(false);
  });

  it('rejects lowercase input', () => {
    expect(TAN_PATTERN.test('abcd12345e')).toBe(false);
  });
});
