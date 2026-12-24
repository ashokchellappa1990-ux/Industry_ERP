import type { OrganizationStatus } from '../../../organization/models/organization.model';
import type {
  PermissionCatalogItem,
  Role,
  RoleListItem,
  RoleListQuery,
  RoleListResult,
  RoleOption,
  RoleStatus,
  RoleSummaryCounts,
} from '../../models/role.model';

export interface AccessibleOrganization {
  id: string;
  organizationCode: string;
  organizationName: string;
  organizationStatus: OrganizationStatus;
}

export interface CreateRoleRow {
  organizationId: string;
  roleCode: string;
  roleName: string;
  description?: string;
}

export interface UpdateRoleRow extends CreateRoleRow {
  roleStatus: RoleStatus;
}

export interface RoleManagementRepository {
  findAccessibleOrganizationForUser(organizationId: string, userId: string): Promise<AccessibleOrganization | null>;
  list(userId: string, query: RoleListQuery): Promise<RoleListResult>;
  summaryCounts(userId: string): Promise<RoleSummaryCounts>;
  listOptions(userId: string, organizationId: string): Promise<RoleOption[]>;
  listPermissionCatalog(): Promise<PermissionCatalogItem[]>;
  getRolePermissionIds(roleId: string): Promise<string[]>;
  deleteRolePermissions(roleId: string): Promise<void>;
  insertRolePermission(roleId: string, permissionId: string): Promise<void>;
  create(input: CreateRoleRow, createdBy: string): Promise<Role>;
  update(roleId: string, input: UpdateRoleRow, updatedBy: string): Promise<Role | null>;
  updateStatus(roleId: string, status: RoleStatus, updatedBy: string): Promise<Role | null>;
  findById(roleId: string): Promise<Role | null>;
  findListItemById(roleId: string): Promise<RoleListItem | null>;
  findByIdForUser(roleId: string, userId: string): Promise<Role | null>;
}
