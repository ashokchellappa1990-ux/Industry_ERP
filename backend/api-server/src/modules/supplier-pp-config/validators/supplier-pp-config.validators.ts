import { z } from 'zod';

const idField = (label: string) =>
  z
    .string({ required_error: `${label} is required` })
    .regex(/^\d+$/, `A valid ${label} selection is required`);

const dateField = (label: string) =>
  z.string({ required_error: `${label} is required` }).regex(/^\d{4}-\d{2}-\d{2}$/, `A valid ${label} is required`);

export const createSupplierPpConfigSchema = z.object({
  organizationId: idField('organization'),
  supplierId: idField('supplier'),
  itemId: idField('item'),
  ppRate: z
    .number({ required_error: 'PP rate is required', invalid_type_error: 'PP rate must be a number' })
    .min(0, 'PP rate cannot be negative'),
  effectiveFrom: dateField('effective from date'),
});

export type CreateSupplierPpConfigRequestBody = z.infer<typeof createSupplierPpConfigSchema>;

// Same shape as creation - editing a config resubmits the whole form. configStatus is edit-only
// (optional, so an omitted status leaves it unchanged) - a brand new config is always active.
export const updateSupplierPpConfigSchema = createSupplierPpConfigSchema.and(z.object({ configStatus: z.enum(['active', 'inactive']).optional() }));

export type UpdateSupplierPpConfigRequestBody = z.infer<typeof updateSupplierPpConfigSchema>;

export const updateSupplierPpConfigStatusSchema = z.object({
  configStatus: z.enum(['active', 'inactive'], { required_error: 'configStatus is required' }),
});

export type UpdateSupplierPpConfigStatusRequestBody = z.infer<typeof updateSupplierPpConfigStatusSchema>;

export const supplierPpConfigListQuerySchema = z.object({
  organizationId: z.string().regex(/^\d+$/).optional(),
  supplierId: z.string().regex(/^\d+$/).optional(),
  itemId: z.string().regex(/^\d+$/).optional(),
  configStatus: z.enum(['active', 'inactive']).optional(),
  sortColumn: z.enum(['supplierName', 'itemName', 'ppRate', 'effectiveFrom', 'configStatus', 'createdAt']).default('createdAt'),
  sortDirection: z.enum(['asc', 'desc']).default('desc'),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
});

export type SupplierPpConfigListRequestQuery = z.infer<typeof supplierPpConfigListQuerySchema>;

export const supplierPpConfigIdParamSchema = z.object({
  configId: z.string().regex(/^\d+$/, 'A valid Supplier PP Config id is required'),
});

export const applicableRateQuerySchema = z.object({
  organizationId: idField('organization'),
  supplierId: idField('supplier'),
  itemId: idField('item'),
  asOfDate: dateField('as-of date'),
});

export type ApplicableRateRequestQuery = z.infer<typeof applicableRateQuerySchema>;
