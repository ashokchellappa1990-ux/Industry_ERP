import { z } from 'zod';

function idField(label: string) {
  return z
    .string({ required_error: `${label} is required` })
    .trim()
    .regex(/^\d+$/, { message: `${label} must be a valid identifier` });
}

const storageLocationCodeSchema = z
  .string({ required_error: 'Storage Location Code is required' })
  .trim()
  .transform((value) => value.toUpperCase())
  .pipe(
    z
      .string()
      .min(2, 'Storage Location Code must be at least 2 characters')
      .max(30, 'Storage Location Code must not exceed 30 characters')
      .regex(/^[A-Z0-9_-]+$/, 'Storage Location Code can only contain uppercase letters, numbers, hyphens and underscores'),
  );

const storageLocationNameSchema = z
  .string({ required_error: 'Storage Location Name is required' })
  .trim()
  .min(2, 'Storage Location Name must be at least 2 characters')
  .max(150, 'Storage Location Name must not exceed 150 characters')
  .regex(/^[A-Za-z0-9 .&'/-]+$/, 'Storage Location Name contains invalid characters');

const descriptionSchema = z.string().trim().max(500, 'Description must not exceed 500 characters').optional();

const remarksSchema = z.string().trim().max(500, 'Remarks must not exceed 500 characters').optional();

export const createStorageLocationSchema = z.object({
  organizationId: idField('Organization'),
  branchId: idField('Branch'),
  warehouseId: idField('Warehouse').optional(),
  storageLocationCode: storageLocationCodeSchema,
  storageLocationName: storageLocationNameSchema,
  storageLocationTypeId: idField('Storage Location Type'),
  description: descriptionSchema,
  parentStorageLocationId: idField('Parent Storage Location').optional(),
  capacity: z.number({ invalid_type_error: 'Capacity must be a number' }).min(0, 'Capacity cannot be negative').optional(),
  capacityUomId: idField('Capacity UOM').optional(),
  inventoryTrackingEnabled: z.boolean().default(true),
  allowMultipleProducts: z.boolean().default(true),
  allowNegativeStock: z.boolean().default(false),
  remarks: remarksSchema,
});

export type CreateStorageLocationRequestBody = z.infer<typeof createStorageLocationSchema>;

// Same shape as creation - editing a storage location resubmits every field.
// storageLocationStatus is edit-only (optional, so an omitted status leaves it unchanged) - a
// brand new storage location is always active.
export const updateStorageLocationSchema = createStorageLocationSchema.and(
  z.object({
    storageLocationStatus: z.enum(['active', 'inactive']).optional(),
  }),
);

export type UpdateStorageLocationRequestBody = z.infer<typeof updateStorageLocationSchema>;

export const updateStorageLocationStatusSchema = z.object({
  storageLocationStatus: z.enum(['active', 'inactive'], { required_error: 'Storage Location Status is required' }),
});

export type UpdateStorageLocationStatusRequestBody = z.infer<typeof updateStorageLocationStatusSchema>;

export const storageLocationListQuerySchema = z.object({
  search: z.string().trim().max(150).optional(),
  organizationId: idField('Organization').optional(),
  branchId: idField('Branch').optional(),
  warehouseId: idField('Warehouse').optional(),
  storageLocationTypeId: idField('Storage Location Type').optional(),
  storageStructure: z.enum(['branch', 'warehouse']).optional(),
  storageLocationStatus: z.enum(['active', 'inactive']).optional(),
  createdAtFrom: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'A valid from date is required').optional(),
  createdAtTo: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'A valid to date is required').optional(),
  sortColumn: z
    .enum(['storageLocationCode', 'storageLocationName', 'organizationName', 'branchName', 'warehouseName', 'storageLocationTypeName', 'storageLocationStatus', 'createdAt'])
    .default('createdAt'),
  sortDirection: z.enum(['asc', 'desc']).default('desc'),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
});

export type StorageLocationListRequestQuery = z.infer<typeof storageLocationListQuerySchema>;

export const storageLocationIdParamSchema = z.object({
  storageLocationId: idField('Storage Location'),
});

export const branchIdParamSchema = z.object({
  branchId: idField('Branch'),
});

export const warehouseIdParamSchema = z.object({
  warehouseId: idField('Warehouse'),
});
