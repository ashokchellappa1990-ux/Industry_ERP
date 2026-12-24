import { z } from 'zod';

const idField = (label: string) =>
  z
    .string({ required_error: `${label} is required` })
    .regex(/^\d+$/, `A valid ${label} selection is required`);

// One tier of a slab-based GST rate: a minimum value, an optional maximum value (omitted = "and
// above", meant for the topmost tier), and the GST percent applicable to that value range.
const itemTaxSlabSchema = z
  .object({
    minValue: z.number({ invalid_type_error: 'Minimum value must be a number' }).min(0, 'Minimum value cannot be negative'),
    maxValue: z.number({ invalid_type_error: 'Maximum value must be a number' }).min(0, 'Maximum value cannot be negative').optional(),
    gstPercent: z
      .number({ invalid_type_error: 'GST percent must be a number' })
      .min(0, 'GST percent cannot be negative')
      .max(100, 'GST percent cannot be more than 100'),
  })
  .refine((slab) => slab.maxValue === undefined || slab.maxValue > slab.minValue, {
    message: 'Maximum value must be greater than the minimum value',
    path: ['maxValue'],
  });

export const createItemSchema = z
  .object({
    organizationId: idField('organization'),
    branchId: idField('branch').optional(),
    itemTypeId: idField('item type'),
    itemCategoryId: idField('item category').optional(),
    baseUomId: idField('unit of measure'),
    itemCode: z
      .string({ required_error: 'Item code is required' })
      .trim()
      .toUpperCase()
      .min(2, 'Item code must be at least 2 characters long')
      .max(30, 'Item code must be at most 30 characters long')
      .regex(/^[A-Z0-9_-]+$/, 'Item code may only contain uppercase letters, numbers, hyphens and underscores'),
    itemName: z
      .string({ required_error: 'Item name is required' })
      .trim()
      .min(2, 'Item name must be at least 2 characters long')
      .max(150, 'Item name must be at most 150 characters long')
      .regex(/^[A-Za-z0-9 .&'/-]+$/, "Item name may only contain letters, numbers, spaces and & . - ' /"),
    displayName: z.string().trim().max(150, 'Display name must be at most 150 characters long').optional(),
    brandName: z.string().trim().max(100, 'Brand name must be at most 100 characters long').optional(),
    shortDescription: z.string().trim().max(500, 'Short description must be at most 500 characters long').optional(),
    hsnCode: z
      .string()
      .trim()
      .regex(/^(\d{4}|\d{6}|\d{8})$/, 'HSN/SAC code must be exactly 4, 6 or 8 digits')
      .optional(),
    gstRateType: z.enum(['flat', 'slab']).default('flat'),
    // Only meaningful when gstRateType is 'flat' - slab rates live in taxSlabs instead.
    gstRatePercent: z
      .number({ invalid_type_error: 'GST rate must be a number' })
      .min(0, 'GST rate cannot be negative')
      .max(100, 'GST rate cannot be more than 100')
      .optional(),
    // Only meaningful when gstRateType is 'slab'; one entry per tax slab tier.
    taxSlabs: z.array(itemTaxSlabSchema).max(20, 'Too many tax slabs').default([]),
    isStockItem: z.boolean().default(true),
    reorderLevel: z.number({ invalid_type_error: 'Reorder level must be a number' }).min(0, 'Reorder level cannot be negative').optional(),
    minimumStockLevel: z.number({ invalid_type_error: 'Minimum stock level must be a number' }).min(0, 'Minimum stock level cannot be negative').optional(),
    maximumStockLevel: z.number({ invalid_type_error: 'Maximum stock level must be a number' }).min(0, 'Maximum stock level cannot be negative').optional(),
    standardPurchaseRate: z.number({ invalid_type_error: 'Standard purchase rate must be a number' }).min(0, 'Standard purchase rate cannot be negative').optional(),
    standardSalesRate: z.number({ invalid_type_error: 'Standard sales rate must be a number' }).min(0, 'Standard sales rate cannot be negative').optional(),
    currencyCode: z.string().trim().length(3, 'A valid currency code is required').toUpperCase().optional(),
    remarks: z.string().trim().max(500, 'Remarks must be at most 500 characters long').optional(),
  })
  .refine((data) => data.minimumStockLevel === undefined || data.maximumStockLevel === undefined || data.maximumStockLevel >= data.minimumStockLevel, {
    message: 'Maximum stock level must be greater than or equal to the minimum stock level',
    path: ['maximumStockLevel'],
  })
  .refine((data) => data.gstRateType !== 'slab' || data.taxSlabs.length > 0, {
    message: 'At least one tax slab is required for slab-based GST',
    path: ['taxSlabs'],
  });

export type CreateItemRequestBody = z.infer<typeof createItemSchema>;

// Same shape as creation - editing an item resubmits the whole form. itemStatus is edit-only
// (optional, so an omitted status leaves it unchanged) - a brand new item is always active.
export const updateItemSchema = createItemSchema.and(z.object({ itemStatus: z.enum(['active', 'inactive']).optional() }));

export type UpdateItemRequestBody = z.infer<typeof updateItemSchema>;

export const updateItemStatusSchema = z.object({
  itemStatus: z.enum(['active', 'inactive'], { required_error: 'itemStatus is required' }),
});

export type UpdateItemStatusRequestBody = z.infer<typeof updateItemStatusSchema>;

export const itemListQuerySchema = z.object({
  search: z.string().trim().max(150).optional(),
  organizationId: z.string().regex(/^\d+$/).optional(),
  branchId: z.string().regex(/^\d+$/).optional(),
  itemTypeId: z.string().regex(/^\d+$/).optional(),
  itemCategoryId: z.string().regex(/^\d+$/).optional(),
  itemScope: z.enum(['organization', 'branch']).optional(),
  itemStatus: z.enum(['active', 'inactive']).optional(),
  createdAtFrom: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'A valid from date is required').optional(),
  createdAtTo: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'A valid to date is required').optional(),
  sortColumn: z.enum(['itemCode', 'itemName', 'organizationName', 'itemTypeName', 'itemCategoryName', 'itemStatus', 'createdAt']).default('createdAt'),
  sortDirection: z.enum(['asc', 'desc']).default('desc'),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
});

export type ItemListRequestQuery = z.infer<typeof itemListQuerySchema>;

export const itemIdParamSchema = z.object({
  itemId: z.string().regex(/^\d+$/, 'A valid item id is required'),
});
