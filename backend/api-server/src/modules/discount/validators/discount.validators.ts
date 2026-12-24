import { z } from 'zod';

const idField = (label: string) =>
  z
    .string({ required_error: `${label} is required` })
    .regex(/^\d+$/, `A valid ${label} selection is required`);

const dateField = (label: string) =>
  z.string({ required_error: `${label} is required` }).regex(/^\d{4}-\d{2}-\d{2}$/, `A valid ${label} is required`);

export const createDiscountSchema = z
  .object({
    organizationId: idField('organization'),
    branchId: idField('branch').optional(),
    discountScope: z.enum(['general', 'customer', 'item', 'customer_item'], { required_error: 'Discount scope is required' }),
    customerId: idField('customer').optional(),
    itemId: idField('item').optional(),
    discountCode: z
      .string({ required_error: 'Discount code is required' })
      .trim()
      .toUpperCase()
      .min(2, 'Discount code must be at least 2 characters long')
      .max(30, 'Discount code must be at most 30 characters long')
      .regex(/^[A-Z0-9_-]+$/, 'Discount code may only contain uppercase letters, numbers, hyphens and underscores'),
    discountName: z
      .string({ required_error: 'Discount name is required' })
      .trim()
      .min(2, 'Discount name must be at least 2 characters long')
      .max(150, 'Discount name must be at most 150 characters long'),
    description: z.string().trim().max(500, 'Description must be at most 500 characters long').optional(),
    discountValueType: z.enum(['percentage', 'flat_amount'], { required_error: 'Discount value type is required' }),
    discountValue: z
      .number({ required_error: 'Discount value is required', invalid_type_error: 'Discount value must be a number' })
      .min(0, 'Discount value cannot be negative'),
    // Only meaningful (and required) when discountValueType is 'flat_amount'.
    currencyCode: z.string().trim().length(3, 'A valid currency code is required').toUpperCase().optional(),
    effectiveFrom: dateField('effective from date'),
    effectiveTo: dateField('effective to date').optional(),
    remarks: z.string().trim().max(500, 'Remarks must be at most 500 characters long').optional(),
  })
  .superRefine((data, ctx) => {
    const needsCustomer = data.discountScope === 'customer' || data.discountScope === 'customer_item';
    const needsItem = data.discountScope === 'item' || data.discountScope === 'customer_item';

    if (needsCustomer && !data.customerId) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['customerId'], message: 'Customer is required for this discount scope' });
    }
    if (!needsCustomer && data.customerId) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['customerId'], message: 'Customer must not be set for this discount scope' });
    }
    if (needsItem && !data.itemId) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['itemId'], message: 'Item is required for this discount scope' });
    }
    if (!needsItem && data.itemId) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['itemId'], message: 'Item must not be set for this discount scope' });
    }

    if (data.discountValueType === 'percentage') {
      if (data.discountValue > 100) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['discountValue'], message: 'A percentage discount cannot be more than 100' });
      }
      if (data.currencyCode) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['currencyCode'], message: 'Currency must not be set for a percentage discount' });
      }
    } else if (!data.currencyCode) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['currencyCode'], message: 'Currency is required for a flat amount discount' });
    }

    if (data.effectiveTo && data.effectiveTo < data.effectiveFrom) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['effectiveTo'], message: 'Effective to date must be on or after the effective from date' });
    }
  });

export type CreateDiscountRequestBody = z.infer<typeof createDiscountSchema>;

// Same shape as creation - editing a discount resubmits the whole form. discountStatus is
// edit-only (optional, so an omitted status leaves it unchanged) - a brand new discount is always
// active.
export const updateDiscountSchema = createDiscountSchema.and(z.object({ discountStatus: z.enum(['active', 'inactive']).optional() }));

export type UpdateDiscountRequestBody = z.infer<typeof updateDiscountSchema>;

export const updateDiscountStatusSchema = z.object({
  discountStatus: z.enum(['active', 'inactive'], { required_error: 'discountStatus is required' }),
});

export type UpdateDiscountStatusRequestBody = z.infer<typeof updateDiscountStatusSchema>;

export const discountListQuerySchema = z.object({
  search: z.string().trim().max(150).optional(),
  organizationId: z.string().regex(/^\d+$/).optional(),
  branchId: z.string().regex(/^\d+$/).optional(),
  discountScope: z.enum(['general', 'customer', 'item', 'customer_item']).optional(),
  customerId: z.string().regex(/^\d+$/).optional(),
  itemId: z.string().regex(/^\d+$/).optional(),
  discountStatus: z.enum(['active', 'inactive']).optional(),
  createdAtFrom: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'A valid from date is required').optional(),
  createdAtTo: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'A valid to date is required').optional(),
  sortColumn: z.enum(['discountCode', 'discountName', 'organizationName', 'discountScope', 'effectiveFrom', 'discountStatus', 'createdAt']).default('createdAt'),
  sortDirection: z.enum(['asc', 'desc']).default('desc'),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
});

export type DiscountListRequestQuery = z.infer<typeof discountListQuerySchema>;

export const discountIdParamSchema = z.object({
  discountId: z.string().regex(/^\d+$/, 'A valid discount id is required'),
});
