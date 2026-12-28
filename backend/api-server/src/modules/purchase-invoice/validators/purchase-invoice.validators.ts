import { z } from 'zod';

const idField = (label: string) =>
  z
    .string({ required_error: `${label} is required` })
    .regex(/^\d+$/, `A valid ${label} selection is required`);

export const postPurchaseInvoiceSchema = z.object({
  organizationId: idField('organization'),
  grnId: idField('GRN'),
});

export type PostPurchaseInvoiceRequestBody = z.infer<typeof postPurchaseInvoiceSchema>;

export const purchaseInvoiceIdParamSchema = z.object({
  purchaseInvoiceId: z.string().regex(/^\d+$/, 'A valid purchase invoice id is required'),
});

export const grnIdParamSchema = z.object({
  grnId: z.string().regex(/^\d+$/, 'A valid GRN id is required'),
});

export const byGrnQuerySchema = z.object({
  organizationId: idField('organization'),
});

export type ByGrnRequestQuery = z.infer<typeof byGrnQuerySchema>;

export const previewPurchaseInvoiceQuerySchema = z.object({
  organizationId: idField('organization'),
  grnId: idField('GRN'),
});

export type PreviewPurchaseInvoiceRequestQuery = z.infer<typeof previewPurchaseInvoiceQuerySchema>;

export const cancelPurchaseInvoiceSchema = z.object({
  remarks: z.string().trim().max(500).optional(),
});

export type CancelPurchaseInvoiceRequestBody = z.infer<typeof cancelPurchaseInvoiceSchema>;
