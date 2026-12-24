export interface TaxTypeMetadata {
  fieldLabel?: string;
  placeholder?: string;
  minLength?: number;
  maxLength?: number;
  registrationRequired?: boolean;
  expiryDateApplicable?: boolean;
}

/** ENTITY_NATURE master metadata - panHolderCode is the PAN holder-category letter (see
 * indian-tax-id.util.ts's PAN_HOLDER_CATEGORIES) this Nature of Entity is expected to match. */
export interface EntityNatureMetadata {
  panHolderCode?: string;
}

export interface CommonMaster {
  id: string;
  masterType: string;
  masterCode: string;
  masterName: string;
  description: string | null;
  parentId: string | null;
  countryCode: string | null;
  displayOrder: number;
  isDefault: boolean;
  metadata: TaxTypeMetadata | EntityNatureMetadata | Record<string, unknown> | null;
}
