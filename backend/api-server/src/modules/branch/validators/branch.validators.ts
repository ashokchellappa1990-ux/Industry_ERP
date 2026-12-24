import { z } from 'zod';

const idField = (label: string) =>
  z
    .string({ required_error: `${label} is required` })
    .regex(/^\d+$/, `A valid ${label} selection is required`);

const isoDateSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Date must be a valid date in YYYY-MM-DD format')
  .refine((value) => !Number.isNaN(Date.parse(value)), 'Date must be a valid calendar date');

function mobileNumberSchema(label: string): z.ZodString;
function mobileNumberSchema(label: string, required: false): z.ZodOptional<z.ZodString>;
function mobileNumberSchema(label: string, required = true) {
  const base = z.string().trim().regex(/^\+?[1-9]\d{7,14}$/, `A valid ${label} is required, e.g. +14155551234`);
  return required === false ? base.optional() : base;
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

const addressSchema = z.object({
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
    .string({ required_error: 'PIN / Postal code is required' })
    .trim()
    .min(3, 'PIN / Postal code must be at least 3 characters long')
    .max(20, 'PIN / Postal code must be at most 20 characters long')
    .regex(/^[A-Za-z0-9 -]+$/, 'PIN / Postal code may only contain letters, numbers, spaces and hyphens'),
  latitude: z.number().min(-90, 'Latitude must be between -90 and 90').max(90, 'Latitude must be between -90 and 90').optional(),
  longitude: z.number().min(-180, 'Longitude must be between -180 and 180').max(180, 'Longitude must be between -180 and 180').optional(),
});

const contactSchema = z.object({
  contactPerson: z
    .string({ required_error: 'Contact person is required' })
    .trim()
    .min(2, 'Contact person must be at least 2 characters long')
    .max(150, 'Contact person must be at most 150 characters long')
    .regex(/^[A-Za-z .'-]+$/, "Contact person may only contain letters, spaces, periods, apostrophes and hyphens"),
  designation: z.string().trim().max(100, 'Designation must be at most 100 characters long').optional(),
  mobileNumber: mobileNumberSchema('mobile number'),
  alternateMobileNumber: mobileNumberSchema('alternate mobile number', false),
  email: z.string().trim().toLowerCase().max(254, 'Email must be at most 254 characters long').email('A valid email address is required').optional(),
  landlineNumber: z.string().trim().max(20, 'Landline number must be at most 20 characters long').optional(),
});

const taxRegistrationSchema = z
  .object({
    taxTypeId: idField('tax type'),
    // Every Indian tax identifier (GSTIN/PAN/TAN included) is stored and compared uppercase,
    // regardless of the case the user typed it in.
    registrationNumber: z.string().trim().toUpperCase().max(50, 'Tax registration number must be at most 50 characters long').optional(),
    effectiveDate: isoDateSchema.optional(),
    expiryDate: isoDateSchema.optional(),
  })
  .refine((data) => !data.effectiveDate || !data.expiryDate || data.expiryDate > data.effectiveDate, {
    message: 'Registration expiry date must be later than the effective date',
    path: ['expiryDate'],
  });

export const createBranchSchema = z
  .object({
    organizationId: idField('organization'),
    branchEntityTypeId: idField('branch entity type'),
    entityNatureId: idField('nature of entity').optional(),
    parentBranchId: idField('parent branch').optional(),
    branchName: z
      .string({ required_error: 'Branch name is required' })
      .trim()
      .min(2, 'Branch name must be at least 2 characters long')
      .max(150, 'Branch name must be at most 150 characters long')
      .regex(/^[A-Za-z0-9 .&'/-]+$/, "Branch name may only contain letters, numbers, spaces and & . - ' /"),
    branchCode: z
      .string({ required_error: 'Branch code is required' })
      .trim()
      .toUpperCase()
      .min(2, 'Branch code must be at least 2 characters long')
      .max(30, 'Branch code must be at most 30 characters long')
      .regex(/^[A-Z0-9_-]+$/, 'Branch code may only contain uppercase letters, numbers, hyphens and underscores'),
    displayName: z.string().trim().max(150, 'Display name must be at most 150 characters long').optional(),
    branchDescription: z.string().trim().max(500, 'Branch description must be at most 500 characters long').optional(),
    effectiveFrom: isoDateSchema,
    effectiveTo: isoDateSchema.optional(),
    addresses: z.array(addressSchema).min(1, 'At least one address is required').max(10, 'Too many addresses'),
    contacts: z.array(contactSchema).min(1, 'At least one contact is required').max(10, 'Too many contacts'),
    taxRegistrations: z.array(taxRegistrationSchema).max(20, 'Too many tax registrations').default([]),
    isPrimaryBranch: z.boolean().default(false),
    remarks: z.string().trim().max(500, 'Remarks must be at most 500 characters long').optional(),
    bankAccounts: z.array(bankAccountSchema).max(10, 'Too many bank accounts').default([]),
  })
  .refine((data) => !data.effectiveTo || data.effectiveTo > data.effectiveFrom, {
    message: 'Effective To must be later than Effective From',
    path: ['effectiveTo'],
  });

export type CreateBranchRequestBody = z.infer<typeof createBranchSchema>;

// Same shape as creation - editing a branch resubmits every section of the form, and the child
// collections (addresses/contacts/tax registrations/bank accounts) use replace-all semantics
// either way. branchStatus is edit-only (optional, so an omitted status leaves it unchanged) - a
// brand new branch is always active.
export const updateBranchSchema = createBranchSchema.and(z.object({ branchStatus: z.enum(['active', 'inactive']).optional() }));

export type UpdateBranchRequestBody = z.infer<typeof updateBranchSchema>;

export const updateBranchStatusSchema = z.object({
  branchStatus: z.enum(['active', 'inactive'], { required_error: 'branchStatus is required' }),
});

export type UpdateBranchStatusRequestBody = z.infer<typeof updateBranchStatusSchema>;

export const branchListQuerySchema = z.object({
  search: z.string().trim().max(150).optional(),
  organizationId: z.string().regex(/^\d+$/).optional(),
  branchEntityTypeId: z.string().regex(/^\d+$/).optional(),
  countryCode: z.string().trim().length(2).toUpperCase().optional(),
  stateId: z.string().regex(/^\d+$/).optional(),
  district: z.string().trim().max(100).optional(),
  branchStatus: z.enum(['active', 'inactive']).optional(),
  isPrimaryBranch: z
    .enum(['true', 'false'])
    .transform((value) => value === 'true')
    .optional(),
  createdAtFrom: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'A valid from date is required').optional(),
  createdAtTo: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'A valid to date is required').optional(),
  sortColumn: z.enum(['branchCode', 'branchName', 'organizationName', 'branchEntityTypeName', 'city', 'branchStatus', 'createdAt']).default('createdAt'),
  sortDirection: z.enum(['asc', 'desc']).default('desc'),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
});

export type BranchListRequestQuery = z.infer<typeof branchListQuerySchema>;

export const branchIdParamSchema = z.object({
  branchId: z.string().regex(/^\d+$/, 'A valid branch id is required'),
});

export const parentBranchOptionsQuerySchema = z.object({
  organizationId: z.string().regex(/^\d+$/, 'A valid organization id is required'),
  excludeBranchId: z.string().regex(/^\d+$/).optional(),
});
