import { z } from 'zod';

const idField = (label: string) =>
  z
    .string({ required_error: `${label} is required` })
    .regex(/^\d+$/, `A valid ${label} selection is required`);

export const createItemCategorySchema = z.object({
  organizationId: idField('organization'),
  parentCategoryId: idField('parent category').optional(),
  categoryName: z
    .string({ required_error: 'Category name is required' })
    .trim()
    .min(1, 'Category name is required')
    .max(150, 'Category name must be at most 150 characters long'),
});

export type CreateItemCategoryRequestBody = z.infer<typeof createItemCategorySchema>;

export const itemCategoryListQuerySchema = z.object({
  organizationId: z.string().regex(/^\d+$/, 'A valid organization id is required'),
});

export type ItemCategoryListRequestQuery = z.infer<typeof itemCategoryListQuerySchema>;
