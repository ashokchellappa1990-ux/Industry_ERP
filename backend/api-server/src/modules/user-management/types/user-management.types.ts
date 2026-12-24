import type { UserStatus } from '../models/user-management.model';

export interface CreateUserInput {
  organizationId: string;
  username: string;
  fullName: string;
  email: string;
  mobileNumber: string;
  temporaryPassword: string;
  roleId: string;
  /** Optional link to an existing employee record in the same organization - not required. */
  employeeId?: string;
}

export interface UpdateUserInput {
  organizationId: string;
  fullName: string;
  email: string;
  mobileNumber: string;
  roleId: string;
  userStatus?: UserStatus;
  employeeId?: string;
}

/** Full editable detail for pre-filling the Add/Edit User form (no password - this form never
 * edits or displays one; a "reset password" action would be a separate, not-yet-built feature). */
export interface UserEditDetail {
  id: string;
  organizationId: string;
  username: string;
  fullName: string;
  email: string;
  mobileNumber: string;
  roleId: string;
  employeeId: string | null;
  userStatus: UserStatus;
}

/** Fully name-resolved user detail for read-only viewing. */
export interface UserViewDetail {
  id: string;
  organizationId: string;
  organizationName: string;
  organizationCode: string;
  username: string;
  fullName: string;
  email: string;
  mobileNumber: string;
  roleId: string;
  roleCode: string;
  roleName: string;
  employeeId: string | null;
  employeeCode: string | null;
  employeeFullName: string | null;
  userStatus: UserStatus;
  createdAt: Date;
  updatedAt: Date;
}
