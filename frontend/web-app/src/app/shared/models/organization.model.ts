export interface CreateTaxRegistrationRequest {
  taxTypeId: string;
  registrationNumber?: string;
  registrationStatusId: string;
  effectiveDate?: string;
  expiryDate?: string;
}

export interface CreateAddressRequest {
  addressTypeId: string;
  addressLine1: string;
  addressLine2?: string;
  countryCode: string;
  stateId: string;
  city: string;
  postalCode: string;
  landmark?: string;
}

export interface CreateContactRequest {
  contactPerson: string;
  email?: string;
  mobileNumber: string;
}

export interface CreateOrganizationRequest {
  organizationName: string;
  displayName?: string;
  organizationCode: string;
  organizationTypeId: string;
  industryTypeId: string;
  entityNatureId?: string;
  businessDescription?: string;
  website?: string;
  countryCode: string;
  baseCurrencyCode: string;
  timezone: string;
  dateFormat: string;
  numberFormat: string;
  languageCode: string;
  taxRegistrations: CreateTaxRegistrationRequest[];
  primaryContactPerson: string;
  businessEmail: string;
  mobileNumber: string;
  alternateContactNumber?: string;
  addresses: CreateAddressRequest[];
  additionalContacts: CreateContactRequest[];
}

/** Full editable detail for the organization setup form's edit mode - every raw master id and
 * child collection the create payload needs, not just display-friendly resolved names. */
export interface OrganizationEditDetail extends CreateOrganizationRequest {
  id: string;
  hasLogo: boolean;
  organizationStatus: 'active' | 'inactive';
}

// Editing can also flip Active/Inactive - optional so a create request (which never sends it)
// stays assignable to the same shape without carrying a meaningless status field.
export interface UpdateOrganizationRequest extends CreateOrganizationRequest {
  organizationStatus?: 'active' | 'inactive';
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

/** Fully name-resolved, read-only organization detail - everything the View action shows, already
 * resolved server-side so this page never needs to load master lists just to render a label. */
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
  organizationStatus: 'active' | 'inactive';
  createdAt: string;
  hasLogo: boolean;
  taxRegistrations: TaxRegistrationView[];
  addresses: AddressView[];
  additionalContacts: ContactView[];
}

export interface OrganizationSummary {
  id: string;
  organizationCode: string;
  organizationName: string;
  displayName: string | null;
  organizationTypeName: string;
  industryTypeName: string;
  countryName: string;
  businessEmail: string;
  mobileNumber: string;
  organizationStatus: 'active' | 'inactive';
  createdAt: string;
  hasLogo: boolean;
}

/** An organization row for the organizations list page - the summary plus the extra fields the
 * list's hover-preview and expanded-row detail show. */
export interface OrganizationListItem extends OrganizationSummary {
  businessDescription: string | null;
  website: string | null;
  primaryContactPerson: string;
  city: string | null;
  stateName: string | null;
}
