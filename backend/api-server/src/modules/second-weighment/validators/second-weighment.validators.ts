import { z } from 'zod';

const idField = (label: string) =>
  z
    .string({ required_error: `${label} is required` })
    .regex(/^\d+$/, `A valid ${label} selection is required`);

const ENTRY_TYPES = ['DISPATCH', 'RAW_MATERIAL'] as const;

export const createSecondWeighmentSchema = z.object({
  gateEntryId: idField('gate entry'),
  weighbridgeId: idField('weighbridge').optional(),
  tareWeight: z.coerce.number().min(0, 'Tare weight cannot be negative').optional(),
  grossWeight: z.coerce.number().min(0, 'Gross weight cannot be negative').optional(),
  operator: z.string().trim().max(150).optional(),
  remarks: z.string().trim().max(500).optional(),
});

export type CreateSecondWeighmentRequestBody = z.infer<typeof createSecondWeighmentSchema>;

export const updateSecondWeighmentSchema = createSecondWeighmentSchema.omit({ gateEntryId: true });

export type UpdateSecondWeighmentRequestBody = z.infer<typeof updateSecondWeighmentSchema>;

export const secondWeighmentIdParamSchema = z.object({
  id: z.string().regex(/^\d+$/, 'A valid second weighment id is required'),
});

export type SecondWeighmentIdRequestParams = z.infer<typeof secondWeighmentIdParamSchema>;

export const secondWeighmentListQuerySchema = z.object({
  entryType: z.enum(ENTRY_TYPES).optional(),
  search: z.string().trim().max(150).optional(),
  arrivalFrom: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'A valid from date is required').optional(),
  arrivalTo: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'A valid to date is required').optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
});

export type SecondWeighmentListRequestQuery = z.infer<typeof secondWeighmentListQuerySchema>;

export const secondWeighmentSummaryQuerySchema = z.object({
  entryType: z.enum(ENTRY_TYPES).optional(),
});

export type SecondWeighmentSummaryRequestQuery = z.infer<typeof secondWeighmentSummaryQuerySchema>;
