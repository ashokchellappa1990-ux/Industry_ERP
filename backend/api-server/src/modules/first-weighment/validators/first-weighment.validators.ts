import { z } from 'zod';

const idField = (label: string) =>
  z
    .string({ required_error: `${label} is required` })
    .regex(/^\d+$/, `A valid ${label} selection is required`);

const ENTRY_TYPES = ['DISPATCH', 'RAW_MATERIAL'] as const;

export const createFirstWeighmentSchema = z.object({
  gateEntryId: idField('gate entry'),
  weighbridgeId: idField('weighbridge').optional(),
  tareWeight: z.coerce.number().min(0, 'Tare weight cannot be negative').optional(),
  grossWeight: z.coerce.number().min(0, 'Gross weight cannot be negative').optional(),
  operator: z.string().trim().max(150).optional(),
  supplierSlipNetWeight: z.coerce.number().min(0, 'Supplier slip net weight cannot be negative').optional(),
  weightSlipRefNumber: z.string().trim().max(60).optional(),
  inventoryMovementStorageLocationId: idField('inventory movement area').optional(),
  itemId: idField('item').optional(),
  remarks: z.string().trim().max(500).optional(),
});

export type CreateFirstWeighmentRequestBody = z.infer<typeof createFirstWeighmentSchema>;

export const updateFirstWeighmentSchema = createFirstWeighmentSchema.omit({ gateEntryId: true });

export type UpdateFirstWeighmentRequestBody = z.infer<typeof updateFirstWeighmentSchema>;

export const firstWeighmentIdParamSchema = z.object({
  id: z.string().regex(/^\d+$/, 'A valid first weighment id is required'),
});

export type FirstWeighmentIdRequestParams = z.infer<typeof firstWeighmentIdParamSchema>;

export const firstWeighmentListQuerySchema = z.object({
  entryType: z.enum(ENTRY_TYPES).optional(),
  search: z.string().trim().max(150).optional(),
  arrivalFrom: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'A valid from date is required').optional(),
  arrivalTo: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'A valid to date is required').optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
});

export type FirstWeighmentListRequestQuery = z.infer<typeof firstWeighmentListQuerySchema>;

export const firstWeighmentSummaryQuerySchema = z.object({
  entryType: z.enum(ENTRY_TYPES).optional(),
});

export type FirstWeighmentSummaryRequestQuery = z.infer<typeof firstWeighmentSummaryQuerySchema>;
