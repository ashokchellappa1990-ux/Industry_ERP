import type { RoleStatus } from '../models/role.model';

export interface CreateRoleInput {
  organizationId: string;
  roleCode: string;
  roleName: string;
  description?: string;
  permissionIds: string[];
}

export interface UpdateRoleInput extends CreateRoleInput {
  roleStatus?: RoleStatus;
}

/** Full editable detail for pre-filling the Add/Edit Role form, including the checkbox matrix. */
export interface RoleEditDetail extends CreateRoleInput {
  id: string;
  roleStatus: RoleStatus;
}

/** Fully name-resolved role detail for read-only viewing. */
export interface RoleViewDetail {
  id: string;
  organizationId: string | null;
  organizationName: string | null;
  organizationCode: string | null;
  roleCode: string;
  roleName: string;
  description: string | null;
  isSystem: boolean;
  roleStatus: RoleStatus;
  grantedPermissionIds: string[];
  createdAt: Date;
  updatedAt: Date;
}
