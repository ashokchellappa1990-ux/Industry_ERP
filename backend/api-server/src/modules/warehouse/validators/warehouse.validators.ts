import { z } from 'zod';

const idField = (label: string) =>
  z
    .string({ required_error: `${label} is required` })
    .regex(/^\d+$/, `A valid ${label} selection is required`);

function mobileNumberSchema(label: string): z.ZodOptional<z.ZodString> {
  return z
    .string()
    .trim()
    .regex(/^\+?[1-9]\d{7,14}$/, `A valid ${label} is required, e.g. +14155551234`)
    .optional();
}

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
    .max(20, 'Postal code must be at most 20 characters long')
    .regex(/^[A-Za-z0-9 -]+$/, 'Postal code may only contain letters, numbers, spaces and hyphens')
    .optional(),
});

const contactSchema = z.object({
  contactPerson: z
    .string({ required_error: 'Contact person is required' })
    .trim()
    .max(150, 'Contact person must be at most 150 characters long')
    .regex(/^[A-Za-z .'-]+$/, "Contact person may only contain letters, spaces, periods, apostrophes and hyphens"),
  mobileNumber: mobileNumberSchema('mobile number'),
  email: z.string().trim().toLowerCase().max(254, 'Email must be at most 254 characters long').email('A valid email address is required').optional(),
  landlineNumber: z.string().trim().max(20, 'Landline number must be at most 20 characters long').optional(),
});

export const createWarehouseSchema = z.object({
  organizationId: idField('organization'),
  branchId: idField('branch'),
  warehouseCode: z
    .string({ required_error: 'Warehouse code is required' })
    .trim()
    .toUpperCase()
    .min(2, 'Warehouse code must be at least 2 characters long')
    .max(30, 'Warehouse code must be at most 30 characters long')
    .regex(/^[A-Z0-9_-]+$/, 'Warehouse code may only contain uppercase letters, numbers, hyphens and underscores'),
  warehouseName: z
    .string({ required_error: 'Warehouse name is required' })
    .trim()
    .min(2, 'Warehouse name must be at least 2 characters long')
    .max(150, 'Warehouse name must be at most 150 characters long')
    .regex(/^[A-Za-z0-9 .&'/-]+$/, "Warehouse name may only contain letters, numbers, spaces and & . - ' /"),
  warehouseTypeId: idField('warehouse type'),
  warehouseDescription: z.string().trim().max(500, 'Warehouse description must be at most 500 characters long').optional(),
  addresses: z.array(addressSchema).min(1, 'At least one address is required').max(10, 'Too many addresses'),
  contacts: z.array(contactSchema).max(10, 'Too many contacts').default([]),
  isDefault: z.boolean().default(false),
  storageLocationTrackingEnabled: z.boolean().default(false),
  allowMultipleProducts: z.boolean().default(true),
  allowNegativeStock: z.boolean().default(false),
  capacity: z.number().min(0, 'Capacity cannot be negative').optional(),
  capacityUomId: idField('capacity UOM').optional(),
  remarks: z.string().trim().max(500, 'Remarks must be at most 500 characters long').optional(),
});

export type CreateWarehouseRequestBody = z.infer<typeof createWarehouseSchema>;

// Same shape as creation - editing a warehouse resubmits every section of the form, and the child
// collections (addresses/contacts) use replace-all semantics either way. warehouseStatus is
// edit-only (optional, so an omitted status leaves it unchanged) - a brand new warehouse is
// always active.
export const updateWarehouseSchema = createWarehouseSchema.and(z.object({ warehouseStatus: z.enum(['active', 'inactive']).optional() }));

export type UpdateWarehouseRequestBody = z.infer<typeof updateWarehouseSchema>;

export const updateWarehouseStatusSchema = z.object({
  warehouseStatus: z.enum(['active', 'inactive'], { required_error: 'warehouseStatus is required' }),
});

export type UpdateWarehouseStatusRequestBody = z.infer<typeof updateWarehouseStatusSchema>;

export const warehouseListQuerySchema = z.object({
  search: z.string().trim().max(150).optional(),
  organizationId: z.string().regex(/^\d+$/).optional(),
  branchId: z.string().regex(/^\d+$/).optional(),
  warehouseTypeId: z.string().regex(/^\d+$/).optional(),
  warehouseStatus: z.enum(['active', 'inactive']).optional(),
  isDefault: z
    .enum(['true', 'false'])
    .transform((value) => value === 'true')
    .optional(),
  createdAtFrom: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'A valid from date is required').optional(),
  createdAtTo: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'A valid to date is required').optional(),
  sortColumn: z.enum(['warehouseCode', 'warehouseName', 'organizationName', 'branchName', 'warehouseTypeName', 'city', 'warehouseStatus', 'createdAt']).default('createdAt'),
  sortDirection: z.enum(['asc', 'desc']).default('desc'),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
});

export type WarehouseListRequestQuery = z.infer<typeof warehouseListQuerySchema>;

export const warehouseIdParamSchema = z.object({
  warehouseId: z.string().regex(/^\d+$/, 'A valid warehouse id is required'),
});

export const branchIdParamSchema = z.object({
  branchId: z.string().regex(/^\d+$/, 'A valid branch id is required'),
});
