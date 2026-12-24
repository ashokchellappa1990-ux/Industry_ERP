import { z } from 'zod';

const idField = (label: string) =>
  z
    .string({ required_error: `${label} is required` })
    .regex(/^\d+$/, `A valid ${label} selection is required`);

const isoDateSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Date must be a valid date in YYYY-MM-DD format')
  .refine((value) => !Number.isNaN(Date.parse(value)), 'Date must be a valid calendar date');

const taxRegistrationSchema = z
  .object({
    taxTypeId: idField('tax type'),
    // Every Indian tax identifier (GSTIN/PAN/TAN included) is stored and compared uppercase,
    // regardless of the case the user typed it in.
    registrationNumber: z.string().trim().toUpperCase().min(1).max(100).optional(),
    registrationStatusId: idField('tax registration status'),
    effectiveDate: isoDateSchema.optional(),
    expiryDate: isoDateSchema.optional(),
  })
  .refine((data) => !data.effectiveDate || !data.expiryDate || data.expiryDate > data.effectiveDate, {
    message: 'Expiry date must be later than the effective date',
    path: ['expiryDate'],
  });

// Overloaded so the literal `required` argument at each call site narrows the return type -
// a plain `boolean` parameter would otherwise widen every call (required or not) to
// `string | undefined`, since TS return-type inference doesn't see through a runtime ternary.
function personNameSchema(label: string): z.ZodString;
function personNameSchema(label: string, required: false): z.ZodOptional<z.ZodString>;
function personNameSchema(label: string, required = true) {
  const base = z
    .string()
    .trim()
    .min(2, `${label} must be at least 2 characters long`)
    .max(100, `${label} must be at most 100 characters long`)
    .regex(/^[A-Za-z .'-]+$/, `${label} may only contain letters, spaces, periods, apostrophes and hyphens`);
  return required === false ? base.optional() : base;
}

function mobileNumberSchema(label: string): z.ZodString;
function mobileNumberSchema(label: string, required: false): z.ZodOptional<z.ZodString>;
function mobileNumberSchema(label: string, required = true) {
  const base = z.string().trim().regex(/^\+?[1-9]\d{7,14}$/, `A valid ${label} is required, e.g. +14155551234`);
  return required === false ? base.optional() : base;
}

const contactSchema = z.object({
  contactPerson: personNameSchema('Contact person'),
  email: z.string().trim().toLowerCase().max(255, 'Email must be at most 255 characters long').email('A valid email address is required').optional(),
  mobileNumber: mobileNumberSchema('mobile number'),
});

const addressSchema = z.object({
  addressTypeId: idField('address type'),
  addressLine1: z.string({ required_error: 'Address line 1 is required' }).trim().min(1, 'Address line 1 is required').max(150, 'Address line 1 must be at most 150 characters long'),
  addressLine2: z.string().trim().max(150, 'Address line 2 must be at most 150 characters long').optional(),
  countryCode: z.string({ required_error: 'Country is required' }).trim().length(2, 'A valid country is required').toUpperCase(),
  stateId: idField('state / province'),
  city: z.string({ required_error: 'City is required' }).trim().min(1, 'City is required').max(100, 'City must be at most 100 characters long'),
  postalCode: z
    .string({ required_error: 'PIN / ZIP code is required' })
    .trim()
    .min(3, 'PIN / ZIP code must be at least 3 characters long')
    .max(12, 'PIN / ZIP code must be at most 12 characters long')
    .regex(/^[A-Za-z0-9 -]+$/, 'PIN / ZIP code may only contain letters, numbers, spaces and hyphens'),
  landmark: z.string().trim().max(150, 'Landmark must be at most 150 characters long').optional(),
});

export const createOrganizationSchema = z.object({
  organizationName: z
    .string({ required_error: 'Organization name is required' })
    .trim()
    .min(2, 'Organization name must be at least 2 characters long')
    .max(150, 'Organization name must be at most 150 characters long')
    .regex(/^[A-Za-z0-9 .,&'()-]+$/, 'Organization name may only contain letters, numbers, spaces and . , & \' ( ) -'),
  displayName: z
    .string()
    .trim()
    .max(100, 'Display name must be at most 100 characters long')
    .regex(/^[A-Za-z0-9 .,&'()-]*$/, 'Display name may only contain letters, numbers, spaces and . , & \' ( ) -')
    .optional(),
  organizationCode: z
    .string({ required_error: 'Organization code is required' })
    .trim()
    .min(2, 'Organization code must be at least 2 characters long')
    .max(30, 'Organization code must be at most 30 characters long')
    .regex(/^[A-Z0-9-]+$/, 'Organization code may only contain uppercase letters, numbers and hyphens'),
  organizationTypeId: idField('organization type'),
  industryTypeId: idField('industry type'),
  entityNatureId: idField('nature of entity').optional(),
  businessDescription: z.string().trim().max(500, 'Business description must be at most 500 characters long').optional(),
  website: z.string().trim().max(255).url('A valid website URL is required, e.g. https://example.com').optional(),
  countryCode: z.string({ required_error: 'Country is required' }).trim().length(2, 'A valid country is required').toUpperCase(),
  baseCurrencyCode: z.string({ required_error: 'Base currency is required' }).trim().length(3, 'A valid currency code is required').toUpperCase(),
  timezone: z.string({ required_error: 'Time zone is required' }).trim().min(1, 'Time zone is required').max(50),
  dateFormat: z.string({ required_error: 'Date format is required' }).trim().min(1, 'Date format is required').max(20),
  numberFormat: z.string({ required_error: 'Number format is required' }).trim().min(1, 'Number format is required').max(20),
  languageCode: z.string({ required_error: 'Language is required' }).trim().min(1, 'Language is required').max(10),
  taxRegistrations: z.array(taxRegistrationSchema).max(20, 'Too many tax registrations').default([]),
  primaryContactPerson: personNameSchema('Primary contact person'),
  businessEmail: z
    .string({ required_error: 'Business email is required' })
    .trim()
    .toLowerCase()
    .max(255, 'Business email must be at most 255 characters long')
    .email('A valid business email address is required'),
  mobileNumber: mobileNumberSchema('mobile number'),
  alternateContactNumber: mobileNumberSchema('alternate contact number', false),
  addresses: z.array(addressSchema).min(1, 'At least one address is required').max(10, 'Too many addresses'),
  additionalContacts: z.array(contactSchema).max(10, 'Too many additional contacts').default([]),
});

export type CreateOrganizationRequestBody = z.infer<typeof createOrganizationSchema>;

// Same shape as creation - editing an organization resubmits every section of the form, and the
// child collections (tax registrations/addresses/contacts) use replace-all semantics either way.
// organizationStatus is edit-only (optional, so an omitted status leaves it unchanged) - a brand
// new organization is always active, so create never accepts it.
export const updateOrganizationSchema = createOrganizationSchema.extend({
  organizationStatus: z.enum(['active', 'inactive']).optional(),
});

export type UpdateOrganizationRequestBody = z.infer<typeof updateOrganizationSchema>;
