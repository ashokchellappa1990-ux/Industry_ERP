import { z } from 'zod';

const idField = (label: string) =>
  z
    .string({ required_error: `${label} is required` })
    .regex(/^\d+$/, `A valid ${label} selection is required`);

export const refNumberSettingListQuerySchema = z.object({
  organizationId: idField('organization'),
});

export type RefNumberSettingListRequestQuery = z.infer<typeof refNumberSettingListQuerySchema>;

export const refNumberSettingIdParamSchema = z.object({
  id: z.string().regex(/^\d+$/, 'A valid reference number setting id is required'),
});

export const updateRefNumberSettingSchema = z.object({
  organizationId: idField('organization'),
  prefix: z.string().trim().max(20, 'Prefix must be at most 20 characters long').default(''),
  separator: z.string().trim().max(5, 'Separator must be at most 5 characters long').default('/'),
  yearMonthFormat: z.enum(['NONE', 'MONTH', 'MONTH_YEAR', 'CALENDAR_YEAR', 'FINANCIAL_YEAR']).default('FINANCIAL_YEAR'),
  resetFrequency: z.enum(['NEVER', 'MONTHLY', 'CALENDAR_YEAR', 'FINANCIAL_YEAR']).default('FINANCIAL_YEAR'),
  numberWidth: z.coerce.number().int().min(1).max(10, 'Number width must be between 1 and 10'),
  isActive: z.boolean().default(true),
});

export type UpdateRefNumberSettingRequestBody = z.infer<typeof updateRefNumberSettingSchema>;
