import { z } from 'zod';

const idField = (label: string) =>
  z
    .string({ required_error: `${label} is required` })
    .regex(/^\d+$/, `A valid ${label} selection is required`);

export const generalSettingsQuerySchema = z.object({
  organizationId: idField('organization'),
});

export type GeneralSettingsRequestQuery = z.infer<typeof generalSettingsQuerySchema>;

export const updateGeneralSettingsSchema = z.object({
  organizationId: idField('organization'),
  defaultCurrencyMasterId: idField('currency'),
  numberFormatId: idField('number format'),
  qtyDecimalPlaces: z.coerce.number().int().min(0).max(6, 'Qty decimal places must be between 0 and 6'),
  valueDecimalPlaces: z.coerce.number().int().min(0).max(6, 'Value decimal places must be between 0 and 6'),
});

export type UpdateGeneralSettingsRequestBody = z.infer<typeof updateGeneralSettingsSchema>;
