import { z } from 'zod';

const idField = (label: string) =>
  z
    .string({ required_error: `${label} is required` })
    .regex(/^\d+$/, `A valid ${label} selection is required`);

const isoDateSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Date must be a valid date in YYYY-MM-DD format')
  .refine((value) => !Number.isNaN(Date.parse(value)), 'Date must be a valid calendar date');

function mobileNumberSchema(label: string): z.ZodOptional<z.ZodString> {
  return z
    .string()
    .trim()
    .regex(/^\+?[1-9]\d{7,14}$/, `A valid ${label} is required, e.g. +14155551234`)
    .optional();
}

const bankAccountSchema = z
  .object({
    bankName: z.string({ required_error: 'Bank name is required' }).trim().min(1, 'Bank name is required').max(150, 'Bank name must be at most 150 characters long'),
    bankBranchName: z
      .string({ required_error: 'Bank branch name is required' })
      .trim()
      .min(1, 'Bank branch name is required')
      .max(150, 'Bank branch name must be at most 150 characters long'),
    accountHolderName: z
      .string({ required_error: 'Account holder name is required' })
      .trim()
      .min(1, 'Account holder name is required')
      .max(150, 'Account holder name must be at most 150 characters long')
      .regex(/^[A-Za-z .'-]+$/, 'Account holder name may only contain letters, spaces, periods, apostrophes and hyphens'),
    accountNumber: z
      .string({ required_error: 'Account number is required' })
      .trim()
      .min(4, 'Account number must be at least 4 characters long')
      .max(34, 'Account number must be at most 34 characters long')
      .regex(/^[A-Za-z0-9]+$/, 'Account number may only contain letters and numbers'),
    confirmAccountNumber: z.string({ required_error: 'Please confirm the account number' }).trim(),
    accountTypeId: idField('account type'),
    ifscCode: z
      .string()
      .trim()
      .toUpperCase()
      .regex(/^[A-Z0-9]{11}$/, 'IFSC code must be exactly 11 uppercase letters/numbers')
      .optional(),
    swiftCode: z
      .string()
      .trim()
      .toUpperCase()
      .regex(/^[A-Z0-9]{8}([A-Z0-9]{3})?$/, 'SWIFT/BIC code must be 8 or 11 uppercase letters/numbers')
      .optional(),
    micrCode: z
      .string()
      .trim()
      .regex(/^\d{9}$/, 'MICR code must be exactly 9 digits')
      .optional(),
    bankAddress: z.string().trim().max(250, 'Bank address must be at most 250 characters long').optional(),
    countryCode: z.string({ required_error: 'Country is required' }).trim().length(2, 'A valid country is required').toUpperCase(),
    currencyCode: z.string({ required_error: 'Currency is required' }).trim().length(3, 'A valid currency code is required').toUpperCase(),
    accountPurposeId: idField('account purpose'),
    isPrimaryAccount: z.boolean().default(false),
    remarks: z.string().trim().max(500, 'Remarks must be at most 500 characters long').optional(),
  })
  .refine((data) => data.accountNumber === data.confirmAccountNumber, {
    message: 'Account Number and Confirm Account Number do not match',
    path: ['confirmAccountNumber'],
  });

// Exported so other modules whose own record is "also a supplier" (e.g. Transport Company) can
// reuse the exact same address/contact/tax-registration capture rules instead of duplicating them.
export const addressSchema = z.object({
  addressLine1: z
    .string({ required_error: 'Address line 1 is required' })
    .trim()
    .min(1, 'Address line 1 is required')
    .max(150, 'Address line 1 must be at most 150 characters long'),
  addressLine2: z.string().trim().max(150, 'Address line 2 must be at most 150 characters long').optional(),
  countryCode: z.string({ required_error: 'Country is required' }).trim().length(2, 'A valid country is required').toUpperCase(),
  stateId: idField('state'),
  district: z.string().trim().max(100, 'District must be at most 100 characters long').optional(),
  city: z.string({ required_error: 'City / Town / Village is required' }).trim().min(1, 'City / Town / Village is required').max(100, 'City / Town / Village must be at most 100 characters long'),
  postalCode: z
    .string()
    .trim()
    .min(3, 'PIN / Postal code must be at least 3 characters long')
    .max(20, 'PIN / Postal code must be at most 20 characters long')
    .regex(/^[A-Za-z0-9 -]+$/, 'PIN / Postal code may only contain letters, numbers, spaces and hyphens')
    .optional(),
});

export const contactSchema = z.object({
  contactPerson: z
    .string({ required_error: 'Contact person is required' })
    .trim()
    .min(2, 'Contact person must be at least 2 characters long')
    .max(150, 'Contact person must be at most 150 characters long')
    .regex(/^[A-Za-z .'-]+$/, "Contact person may only contain letters, spaces, periods, apostrophes and hyphens"),
  designation: z.string().trim().max(100, 'Designation must be at most 100 characters long').optional(),
  mobileNumber: mobileNumberSchema('mobile number'),
  alternateMobileNumber: mobileNumberSchema('alternate mobile number'),
  email: z.string().trim().toLowerCase().max(254, 'Email must be at most 254 characters long').email('A valid email address is required').optional(),
  landlineNumber: z.string().trim().max(20, 'Landline number must be at most 20 characters long').optional(),
});

export const taxRegistrationSchema = z
  .object({
    taxTypeId: idField('tax type'),
    // Normalized here (not just trimmed) so every tax identifier - GSTIN/PAN/TAN included - is
    // stored and compared consistently uppercase, regardless of how the user typed it.
    registrationNumber: z.string().trim().toUpperCase().max(50, 'Tax registration number must be at most 50 characters long').optional(),
    effectiveDate: isoDateSchema.optional(),
    expiryDate: isoDateSchema.optional(),
  })
  .refine((data) => !data.effectiveDate || !data.expiryDate || data.expiryDate > data.effectiveDate, {
    message: 'Registration expiry date must be later than the effective date',
    path: ['expiryDate'],
  });

export const createSupplierSchema = z.object({
  organizationId: idField('organization'),
  branchId: idField('branch').optional(),
  supplierTypeId: idField('supplier type'),
  entityNatureId: idField('nature of entity').optional(),
  supplierName: z
    .string({ required_error: 'Supplier name is required' })
    .trim()
    .min(2, 'Supplier name must be at least 2 characters long')
    .max(150, 'Supplier name must be at most 150 characters long')
    .regex(/^[A-Za-z0-9 .&'/-]+$/, "Supplier name may only contain letters, numbers, spaces and & . - ' /"),
  displayName: z.string().trim().max(150, 'Display name must be at most 150 characters long').optional(),
  supplierCode: z
    .string({ required_error: 'Supplier code is required' })
    .trim()
    .toUpperCase()
    .min(2, 'Supplier code must be at least 2 characters long')
    .max(30, 'Supplier code must be at most 30 characters long')
    .regex(/^[A-Z0-9_-]+$/, 'Supplier code may only contain uppercase letters, numbers, hyphens and underscores'),
  businessDescription: z.string().trim().max(500, 'Business description must be at most 500 characters long').optional(),
  website: z.string().trim().max(255, 'Website must be at most 255 characters long').url('A valid website URL is required').optional(),
  addresses: z.array(addressSchema).min(1, 'At least one address is required').max(10, 'Too many addresses'),
  contacts: z.array(contactSchema).max(10, 'Too many contacts').default([]),
  taxRegistrations: z.array(taxRegistrationSchema).max(20, 'Too many tax registrations').default([]),
  paymentTermsId: idField('payment terms').optional(),
  creditPeriodDays: z.number({ invalid_type_error: 'Credit period must be a number' }).int().min(0, 'Credit period cannot be negative').optional(),
  currencyCode: z.string().trim().length(3, 'A valid currency code is required').toUpperCase().optional(),
  remarks: z.string().trim().max(500, 'Remarks must be at most 500 characters long').optional(),
  bankAccounts: z.array(bankAccountSchema).max(10, 'Too many bank accounts').default([]),
});

export type AddressRequestBody = z.infer<typeof addressSchema>;
export type ContactRequestBody = z.infer<typeof contactSchema>;
export type TaxRegistrationRequestBody = z.infer<typeof taxRegistrationSchema>;

export type CreateSupplierRequestBody = z.infer<typeof createSupplierSchema>;

// Same shape as creation - editing a supplier resubmits every section of the form, and the child
// collections (addresses/contacts/tax registrations/bank accounts) use replace-all semantics
// either way. supplierStatus is edit-only (optional, so an omitted status leaves it unchanged) - a
// brand new supplier is always active.
export const updateSupplierSchema = createSupplierSchema.and(z.object({ supplierStatus: z.enum(['active', 'inactive']).optional() }));

export type UpdateSupplierRequestBody = z.infer<typeof updateSupplierSchema>;

export const updateSupplierStatusSchema = z.object({
  supplierStatus: z.enum(['active', 'inactive'], { required_error: 'supplierStatus is required' }),
});

export type UpdateSupplierStatusRequestBody = z.infer<typeof updateSupplierStatusSchema>;

export const supplierListQuerySchema = z.object({
  search: z.string().trim().max(150).optional(),
  organizationId: z.string().regex(/^\d+$/).optional(),
  branchId: z.string().regex(/^\d+$/).optional(),
  supplierTypeId: z.string().regex(/^\d+$/).optional(),
  excludeTransportLinked: z.coerce.boolean().optional(),
  countryCode: z.string().trim().length(2).toUpperCase().optional(),
  stateId: z.string().regex(/^\d+$/).optional(),
  supplierScope: z.enum(['organization', 'branch']).optional(),
  supplierStatus: z.enum(['active', 'inactive']).optional(),
  createdAtFrom: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'A valid from date is required').optional(),
  createdAtTo: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'A valid to date is required').optional(),
  sortColumn: z.enum(['supplierCode', 'supplierName', 'organizationName', 'supplierTypeName', 'city', 'supplierStatus', 'createdAt']).default('createdAt'),
  sortDirection: z.enum(['asc', 'desc']).default('desc'),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
});

export type SupplierListRequestQuery = z.infer<typeof supplierListQuerySchema>;

export const supplierIdParamSchema = z.object({
  supplierId: z.string().regex(/^\d+$/, 'A valid supplier id is required'),
});
