export type RoleStatus = 'active' | 'inactive';
export type PermissionActionCode = 'VIEW' | 'CREATE' | 'EDIT' | 'STATUS_TOGGLE';

export interface CreateRoleRequest {
  organizationId: string;
  roleCode: string;
  roleName: string;
  description?: string;
  permissionIds: string[];
}

export interface UpdateRoleRequest extends CreateRoleRequest {
  roleStatus?: RoleStatus;
}

/** Full editable detail for the role setup form's edit mode, including the permission matrix. */
export interface RoleEditDetail extends CreateRoleRequest {
  id: string;
  roleStatus: RoleStatus;
}

/** Fully name-resolved, read-only role detail - everything the View page shows. */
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
  createdAt: string;
  updatedAt: string;
}

/** A role row for the role list page. */
export interface RoleListItem {
  id: string;
  roleCode: string;
  roleName: string;
  description: string | null;
  organizationId: string | null;
  organizationName: string | null;
  organizationCode: string | null;
  isSystem: boolean;
  roleStatus: RoleStatus;
  permissionCount: number;
  createdAt: string;
}

export interface RoleListFilters {
  search?: string;
  organizationId?: string;
  roleStatus?: RoleStatus;
  createdAtFrom?: string;
  createdAtTo?: string;
}

export type RoleListSortColumn = 'roleCode' | 'roleName' | 'organizationName' | 'roleStatus' | 'createdAt';

export interface RoleListQuery {
  filters: RoleListFilters;
  sortColumn: RoleListSortColumn;
  sortDirection: 'asc' | 'desc';
  page: number;
  pageSize: number;
}

export interface RoleListResult {
  items: RoleListItem[];
  totalCount: number;
}

export interface RoleSummaryCounts {
  total: number;
  active: number;
  inactive: number;
}

/** One row of the platform-seeded permission registry. */
export interface PermissionCatalogItem {
  id: string;
  moduleCode: string;
  moduleName: string;
  actionCode: PermissionActionCode;
  actionName: string;
  displayOrder: number;
}

/** The catalog grouped by module - one row per module in the Role Setup permission matrix. */
export interface PermissionModuleGroup {
  moduleCode: string;
  moduleName: string;
  actions: PermissionCatalogItem[];
}

/** id/code/name option, for the User Master role picker. */
export interface RoleOption {
  id: string;
  roleCode: string;
  roleName: string;
}
