import { z } from 'zod';

export const mastersQuerySchema = z.object({
  type: z
    .string({ required_error: 'type is required' })
    .trim()
    .min(1, 'type is required')
    .max(50, 'type must be at most 50 characters long')
    .regex(/^[A-Z_]+$/, 'type must be an uppercase master type code, e.g. INDUSTRY_TYPE'),
  parentId: z
    .string()
    .regex(/^\d+$/, 'parentId must be a valid id')
    .optional(),
  countryCode: z
    .string()
    .trim()
    .length(2, 'countryCode must be a 2-letter ISO country code')
    .toUpperCase()
    .optional(),
});

export type MastersQuery = z.infer<typeof mastersQuerySchema>;
