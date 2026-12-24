import { z } from 'zod';
import { addressSchema, contactSchema } from '../../supplier/validators/supplier.validators';

const idField = (label: string) =>
  z
    .string({ required_error: `${label} is required` })
    .regex(/^\d+$/, `A valid ${label} selection is required`);

export const createTransportCompanySchema = z.object({
  organizationId: idField('organization'),
  branchId: idField('branch').optional(),
  transportCompanyCode: z
    .string({ required_error: 'Transport Company Code is required' })
    .trim()
    .toUpperCase()
    .min(2, 'Transport Company Code must be at least 2 characters long')
    .max(40, 'Transport Company Code must be at most 40 characters long')
    .regex(/^[A-Z0-9_-]+$/, 'Transport Company Code may only contain uppercase letters, numbers, hyphens and underscores'),
  transportCompanyName: z
    .string({ required_error: 'Transport Company Name is required' })
    .trim()
    .min(2, 'Transport Company Name must be at least 2 characters long')
    .max(150, 'Transport Company Name must be at most 150 characters long'),
  // Normalized consistently uppercase, same as every other Indian tax identifier - the deeper
  // GSTIN structural/checksum validation happens server-side in SupplierService, against the
  // tax_registrations row this becomes on the linked supplier.
  gstin: z.string().trim().toUpperCase().max(20, 'GSTIN must be at most 20 characters long').optional(),
  addresses: z.array(addressSchema).min(1, 'At least one address is required').max(10, 'Too many addresses'),
  contacts: z.array(contactSchema).max(10, 'Too many contacts').default([]),
  remarks: z.string().trim().max(500, 'Remarks must be at most 500 characters long').optional(),
});

export type CreateTransportCompanyRequestBody = z.infer<typeof createTransportCompanySchema>;

// Same shape as creation - editing a transport company resubmits the whole form.
// transportCompanyStatus is edit-only (optional, so an omitted status leaves it unchanged) - a
// brand new transport company is always active.
export const updateTransportCompanySchema = createTransportCompanySchema.and(
  z.object({ transportCompanyStatus: z.enum(['active', 'inactive']).optional() }),
);

export type UpdateTransportCompanyRequestBody = z.infer<typeof updateTransportCompanySchema>;

export const updateTransportCompanyStatusSchema = z.object({
  transportCompanyStatus: z.enum(['active', 'inactive'], { required_error: 'transportCompanyStatus is required' }),
});

export type UpdateTransportCompanyStatusRequestBody = z.infer<typeof updateTransportCompanyStatusSchema>;

export const transportCompanyListQuerySchema = z.object({
  search: z.string().trim().max(150).optional(),
  organizationId: z.string().regex(/^\d+$/).optional(),
  branchId: z.string().regex(/^\d+$/).optional(),
  transportCompanyStatus: z.enum(['active', 'inactive']).optional(),
  createdAtFrom: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'A valid from date is required').optional(),
  createdAtTo: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'A valid to date is required').optional(),
  sortColumn: z.enum(['transportCompanyCode', 'transportCompanyName', 'organizationName', 'phone', 'transportCompanyStatus', 'createdAt']).default('createdAt'),
  sortDirection: z.enum(['asc', 'desc']).default('desc'),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(200).default(20),
});

export type TransportCompanyListRequestQuery = z.infer<typeof transportCompanyListQuerySchema>;

export const transportCompanyIdParamSchema = z.object({
  transportCompanyId: z.string().regex(/^\d+$/, 'A valid transport company id is required'),
});

export const transportCompanyOptionsQuerySchema = z.object({
  organizationId: idField('organization'),
});

export type TransportCompanyOptionsRequestQuery = z.infer<typeof transportCompanyOptionsQuerySchema>;
