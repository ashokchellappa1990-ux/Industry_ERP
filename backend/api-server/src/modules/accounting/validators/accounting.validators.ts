import { z } from 'zod';

export const listChartOfAccountsQuerySchema = z.object({
  organizationId: z
    .string({ required_error: 'organization is required' })
    .regex(/^\d+$/, 'A valid organization selection is required'),
});

export type ListChartOfAccountsRequestQuery = z.infer<typeof listChartOfAccountsQuerySchema>;
