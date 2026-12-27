import { z } from 'zod';

const idField = (label: string) =>
  z
    .string({ required_error: `${label} is required` })
    .regex(/^\d+$/, `A valid ${label} selection is required`);

export const purchaseConfigQuerySchema = z.object({
  organizationId: idField('organization'),
});

export type PurchaseConfigRequestQuery = z.infer<typeof purchaseConfigQuerySchema>;

export const updatePurchaseConfigSchema = z.object({
  organizationId: idField('organization'),
  enableTransitPass: z.boolean(),
  transitPassRatePerKg: z.coerce.number().min(0, 'Transit Pass rate per kg cannot be negative'),
});

export type UpdatePurchaseConfigRequestBody = z.infer<typeof updatePurchaseConfigSchema>;
