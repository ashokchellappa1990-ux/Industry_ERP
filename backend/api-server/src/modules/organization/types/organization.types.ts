import type { OrganizationStatus } from '../models/organization.model';

export interface CreateTaxRegistrationInput {
  taxTypeId: string;
  registrationNumber?: string;
  registrationStatusId: string;
  effectiveDate?: string;
  expiryDate?: string;
}

export interface CreateAddressInput {
  addressTypeId: string;
  addressLine1: string;
  addressLine2?: string;
  countryCode: string;
  stateId: string;
  city: string;
  postalCode: string;
  landmark?: string;
}

export interface CreateContactInput {
  contactPerson: string;
  email?: string;
  mobileNumber: string;
  // Only ever set when this input represents the organization's own primary contact (built
  // internally from CreateOrganizationInput.alternateContactNumber); additional-contact submissions
  // from the form never populate this.
  alternateMobileNumber?: string;
}

export interface OrganizationEditDetail extends CreateOrganizationInput {
  id: string;
  hasLogo: boolean;
  organizationStatus: OrganizationStatus;
}

// Editing can also flip Active/Inactive - optional because a direct repository caller (or a
// request that omits it) should leave the current status untouched, not blank it out.
export interface UpdateOrganizationInput extends CreateOrganizationInput {
  organizationStatus?: OrganizationStatus;
}

export interface TaxRegistrationView {
  taxTypeName: string;
  registrationNumber: string | null;
  registrationStatusName: string;
  effectiveDate: string | null;
  expiryDate: string | null;
}

export interface AddressView {
  addressTypeName: string;
  addressLine1: string;
  addressLine2: string | null;
  countryName: string;
  stateName: string;
  city: string;
  postalCode: string;
  landmark: string | null;
  isPrimary: boolean;
}

export interface ContactView {
  contactPerson: string;
  email: string | null;
  mobileNumber: string;
}

/** Fully name-resolved organization detail for read-only viewing - every master id/code the
 * create/edit forms work with is resolved to its display name here, so the frontend never needs
 * to load master lists just to render a label. */
export interface OrganizationViewDetail {
  id: string;
  organizationCode: string;
  organizationName: string;
  displayName: string | null;
  businessDescription: string | null;
  website: string | null;
  organizationTypeName: string;
  industryTypeName: string;
  entityNatureName: string | null;
  countryName: string;
  baseCurrencyName: string;
  timezoneName: string;
  dateFormatName: string;
  numberFormatName: string;
  languageName: string;
  primaryContactPerson: string;
  businessEmail: string;
  mobileNumber: string;
  alternateContactNumber: string | null;
  organizationStatus: string;
  createdAt: Date;
  hasLogo: boolean;
  taxRegistrations: TaxRegistrationView[];
  addresses: AddressView[];
  additionalContacts: ContactView[];
}

export interface CreateOrganizationInput {
  organizationName: string;
  displayName?: string;
  organizationCode: string;
  organizationTypeId: string;
  industryTypeId: string;
  /** References a common_masters ENTITY_NATURE row - used to cross-check a declared PAN's holder
   * category against the organization's own legal nature of entity. */
  entityNatureId?: string;
  businessDescription?: string;
  website?: string;
  countryCode: string;
  baseCurrencyCode: string;
  timezone: string;
  dateFormat: string;
  numberFormat: string;
  languageCode: string;
  taxRegistrations: CreateTaxRegistrationInput[];
  primaryContactPerson: string;
  businessEmail: string;
  mobileNumber: string;
  alternateContactNumber?: string;
  addresses: CreateAddressInput[];
  additionalContacts: CreateContactInput[];
}
