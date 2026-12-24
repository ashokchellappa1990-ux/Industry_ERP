import { z } from 'zod';
import { strongPasswordSchema, usernameSchema } from '../../identity/validators/auth.validators';

const idField = (label: string) =>
  z
    .string({ required_error: `${label} is required` })
    .regex(/^\d+$/, `A valid ${label} selection is required`);

const emailSchema = z
  .string({ required_error: 'Email is required' })
  .trim()
  .toLowerCase()
  .min(1, 'Email is required')
  .max(254, 'Email must be at most 254 characters long')
  .email('A valid email address is required');

const mobileNumberSchema = z
  .string({ required_error: 'A valid mobile number is required' })
  .trim()
  .regex(/^\+?[1-9]\d{7,14}$/, 'A valid mobile number is required, e.g. +14155551234');

export const createUserSchema = z.object({
  organizationId: idField('organization'),
  username: usernameSchema,
  fullName: z
    .string({ required_error: 'Full name is required' })
    .trim()
    .min(1, 'Full name is required')
    .max(150, 'Full name must be at most 150 characters long'),
  email: emailSchema,
  mobileNumber: mobileNumberSchema,
  temporaryPassword: strongPasswordSchema,
  roleId: idField('role'),
  // Optional link to an existing employee record in the same organization - not required.
  employeeId: idField('employee').optional(),
});

export type CreateUserRequestBody = z.infer<typeof createUserSchema>;

// Profile + role fields only - the temporary password is a one-time, create-only concept; a
// "reset password" action would be a separate, not-yet-built feature. userStatus is edit-only
// (optional, so an omitted status leaves it unchanged) - a brand new user is always active.
export const updateUserSchema = z.object({
  organizationId: idField('organization'),
  fullName: z
    .string({ required_error: 'Full name is required' })
    .trim()
    .min(1, 'Full name is required')
    .max(150, 'Full name must be at most 150 characters long'),
  email: emailSchema,
  mobileNumber: mobileNumberSchema,
  roleId: idField('role'),
  userStatus: z.enum(['active', 'suspended']).optional(),
  employeeId: idField('employee').optional(),
});

export type UpdateUserRequestBody = z.infer<typeof updateUserSchema>;

export const updateUserStatusSchema = z.object({
  userStatus: z.enum(['active', 'suspended'], { required_error: 'userStatus is required' }),
});

export type UpdateUserStatusRequestBody = z.infer<typeof updateUserStatusSchema>;

export const userListQuerySchema = z.object({
  search: z.string().trim().max(150).optional(),
  organizationId: z.string().regex(/^\d+$/).optional(),
  roleId: z.string().regex(/^\d+$/).optional(),
  userStatus: z.enum(['active', 'suspended']).optional(),
  createdAtFrom: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'A valid from date is required').optional(),
  createdAtTo: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'A valid to date is required').optional(),
  sortColumn: z.enum(['username', 'fullName', 'organizationName', 'roleName', 'userStatus', 'createdAt']).default('createdAt'),
  sortDirection: z.enum(['asc', 'desc']).default('desc'),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
});

export type UserListRequestQuery = z.infer<typeof userListQuerySchema>;

export const userIdParamSchema = z.object({
  userId: z.string().regex(/^\d+$/, 'A valid user id is required'),
});
