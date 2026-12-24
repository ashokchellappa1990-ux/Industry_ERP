import { z } from 'zod';

const idField = (label: string) =>
  z
    .string({ required_error: `${label} is required` })
    .regex(/^\d+$/, `A valid ${label} selection is required`);

const isoDateSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Date must be a valid date in YYYY-MM-DD format')
  .refine((value) => !Number.isNaN(Date.parse(value)), 'Date must be a valid calendar date');

const requiredMobileNumberSchema = (label: string) =>
  z
    .string({ required_error: `A valid ${label} is required` })
    .trim()
    .regex(/^\+?[1-9]\d{7,14}$/, `A valid ${label} is required, e.g. +14155551234`);

const optionalMobileNumberSchema = (label: string) => requiredMobileNumberSchema(label).optional();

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
  city: z
    .string({ required_error: 'City / Town / Village is required' })
    .trim()
    .min(1, 'City / Town / Village is required')
    .max(100, 'City / Town / Village must be at most 100 characters long'),
  postalCode: z
    .string()
    .trim()
    .min(3, 'PIN / Postal code must be at least 3 characters long')
    .max(20, 'PIN / Postal code must be at most 20 characters long')
    .regex(/^[A-Za-z0-9 -]+$/, 'PIN / Postal code may only contain letters, numbers, spaces and hyphens')
    .optional(),
});

const emergencyContactSchema = z.object({
  contactName: z
    .string({ required_error: 'Emergency contact name is required' })
    .trim()
    .min(2, 'Emergency contact name must be at least 2 characters long')
    .max(150, 'Emergency contact name must be at most 150 characters long')
    .regex(/^[A-Za-z .'-]+$/, "Emergency contact name may only contain letters, spaces, periods, apostrophes and hyphens"),
  relationship: z.string().trim().max(100, 'Relationship must be at most 100 characters long').optional(),
  mobileNumber: requiredMobileNumberSchema('emergency contact mobile number'),
  alternateMobileNumber: optionalMobileNumberSchema('alternate mobile number'),
  email: z.string().trim().toLowerCase().max(254, 'Email must be at most 254 characters long').email('A valid email address is required').optional(),
});

export const createEmployeeSchema = z.object({
  organizationId: idField('organization'),
  branchId: idField('branch'),
  employeeCode: z
    .string({ required_error: 'Employee code is required' })
    .trim()
    .toUpperCase()
    .min(2, 'Employee code must be at least 2 characters long')
    .max(30, 'Employee code must be at most 30 characters long')
    .regex(/^[A-Z0-9_-]+$/, 'Employee code may only contain uppercase letters, numbers, hyphens and underscores'),
  fullName: z
    .string({ required_error: 'Full name is required' })
    .trim()
    .min(2, 'Full name must be at least 2 characters long')
    .max(150, 'Full name must be at most 150 characters long')
    .regex(/^[A-Za-z .'-]+$/, "Full name may only contain letters, spaces, periods, apostrophes and hyphens"),
  dateOfBirth: isoDateSchema.optional(),
  gender: z.enum(['male', 'female', 'other']).optional(),
  mobileNumber: requiredMobileNumberSchema('mobile number'),
  alternateMobileNumber: optionalMobileNumberSchema('alternate mobile number'),
  personalEmail: z.string().trim().toLowerCase().max(254, 'Email must be at most 254 characters long').email('A valid email address is required').optional(),
  departmentId: idField('department'),
  designationId: idField('designation'),
  employmentTypeId: idField('employment type'),
  dateOfJoining: isoDateSchema,
  dateOfLeaving: isoDateSchema.optional(),
  reportingManagerId: idField('reporting manager').optional(),
  remarks: z.string().trim().max(500, 'Remarks must be at most 500 characters long').optional(),
  address: addressSchema.optional(),
  emergencyContact: emergencyContactSchema.optional(),
}).refine((data) => !data.dateOfLeaving || data.dateOfLeaving > data.dateOfJoining, {
  message: 'Date of leaving must be later than the date of joining',
  path: ['dateOfLeaving'],
});

export type CreateEmployeeRequestBody = z.infer<typeof createEmployeeSchema>;

// Same shape as creation - editing an employee resubmits the whole form. employeeStatus is
// edit-only (optional, so an omitted status leaves it unchanged) - a brand new employee is always
// active.
export const updateEmployeeSchema = createEmployeeSchema.and(z.object({ employeeStatus: z.enum(['active', 'inactive']).optional() }));

export type UpdateEmployeeRequestBody = z.infer<typeof updateEmployeeSchema>;

export const updateEmployeeStatusSchema = z.object({
  employeeStatus: z.enum(['active', 'inactive'], { required_error: 'employeeStatus is required' }),
});

export type UpdateEmployeeStatusRequestBody = z.infer<typeof updateEmployeeStatusSchema>;

export const employeeListQuerySchema = z.object({
  search: z.string().trim().max(150).optional(),
  organizationId: z.string().regex(/^\d+$/).optional(),
  branchId: z.string().regex(/^\d+$/).optional(),
  departmentId: z.string().regex(/^\d+$/).optional(),
  employeeStatus: z.enum(['active', 'inactive']).optional(),
  dateOfJoiningFrom: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'A valid from date is required').optional(),
  dateOfJoiningTo: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'A valid to date is required').optional(),
  sortColumn: z.enum(['employeeCode', 'fullName', 'branchName', 'departmentName', 'designationName', 'employeeStatus', 'dateOfJoining', 'createdAt']).default('createdAt'),
  sortDirection: z.enum(['asc', 'desc']).default('desc'),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
});

export type EmployeeListRequestQuery = z.infer<typeof employeeListQuerySchema>;

export const employeeIdParamSchema = z.object({
  employeeId: z.string().regex(/^\d+$/, 'A valid employee id is required'),
});

export const employeeOptionsQuerySchema = z.object({
  organizationId: idField('organization'),
  excludeEmployeeId: z.string().regex(/^\d+$/).optional(),
});

export type EmployeeOptionsRequestQuery = z.infer<typeof employeeOptionsQuerySchema>;
