import { z } from 'zod';

const idField = (label: string) =>
  z
    .string({ required_error: `${label} is required` })
    .regex(/^\d+$/, `A valid ${label} selection is required`);

export const createRoleSchema = z.object({
  organizationId: idField('organization'),
  roleCode: z
    .string({ required_error: 'Role code is required' })
    .trim()
    .toUpperCase()
    .min(2, 'Role code must be at least 2 characters long')
    .max(50, 'Role code must be at most 50 characters long')
    .regex(/^[A-Z0-9_-]+$/, 'Role code may only contain uppercase letters, numbers, hyphens and underscores'),
  roleName: z
    .string({ required_error: 'Role name is required' })
    .trim()
    .min(2, 'Role name must be at least 2 characters long')
    .max(100, 'Role name must be at most 100 characters long'),
  description: z.string().trim().max(255, 'Description must be at most 255 characters long').optional(),
  permissionIds: z.array(idField('permission')).default([]),
});

export type CreateRoleRequestBody = z.infer<typeof createRoleSchema>;

// Same shape as creation - editing a role resubmits the whole form, including its permission
// matrix. roleStatus is edit-only (optional, so an omitted status leaves it unchanged) - a brand
// new custom role is always active.
export const updateRoleSchema = createRoleSchema.and(z.object({ roleStatus: z.enum(['active', 'inactive']).optional() }));

export type UpdateRoleRequestBody = z.infer<typeof updateRoleSchema>;

export const updateRoleStatusSchema = z.object({
  roleStatus: z.enum(['active', 'inactive'], { required_error: 'roleStatus is required' }),
});

export type UpdateRoleStatusRequestBody = z.infer<typeof updateRoleStatusSchema>;

export const roleListQuerySchema = z.object({
  search: z.string().trim().max(150).optional(),
  organizationId: z.string().regex(/^\d+$/).optional(),
  roleStatus: z.enum(['active', 'inactive']).optional(),
  createdAtFrom: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'A valid from date is required').optional(),
  createdAtTo: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'A valid to date is required').optional(),
  sortColumn: z.enum(['roleCode', 'roleName', 'organizationName', 'roleStatus', 'createdAt']).default('createdAt'),
  sortDirection: z.enum(['asc', 'desc']).default('desc'),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
});

export type RoleListRequestQuery = z.infer<typeof roleListQuerySchema>;

export const roleIdParamSchema = z.object({
  roleId: z.string().regex(/^\d+$/, 'A valid role id is required'),
});

export const myPermissionsQuerySchema = z.object({
  organizationId: idField('organization'),
});

export type MyPermissionsRequestQuery = z.infer<typeof myPermissionsQuerySchema>;

export const roleOptionsQuerySchema = z.object({
  organizationId: idField('organization'),
});

export type RoleOptionsRequestQuery = z.infer<typeof roleOptionsQuerySchema>;
