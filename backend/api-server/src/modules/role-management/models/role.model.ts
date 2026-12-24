export type RoleStatus = 'active' | 'inactive';
export type PermissionActionCode = 'VIEW' | 'CREATE' | 'EDIT' | 'STATUS_TOGGLE';

export interface Role {
  id: string;
  organizationId: string | null;
  tenantId: string | null;
  roleCode: string;
  roleName: string;
  description: string | null;
  isSystem: boolean;
  roleStatus: RoleStatus;
  createdBy: string | null;
  updatedBy: string | null;
  createdAt: Date;
  updatedAt: Date;
}

/** A role row for the role list page, with the organization name resolved for display. */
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
  createdAt: Date;
}

export interface RoleListFilters {
  search?: string;
  organizationId?: string;
  roleStatus?: RoleStatus;
  createdAtFrom?: string;
  createdAtTo?: string;
}

export const ROLE_LIST_SORTABLE_COLUMNS = {
  roleCode: 'r.role_code',
  roleName: 'r.role_name',
  organizationName: 'o.organization_name',
  roleStatus: 'r.role_status',
  createdAt: 'r.created_at',
} as const;

export type RoleListSortColumn = keyof typeof ROLE_LIST_SORTABLE_COLUMNS;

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

/** One row of the platform-seeded permission registry - see migration 049. */
export interface PermissionCatalogItem {
  id: string;
  moduleCode: string;
  moduleName: string;
  actionCode: PermissionActionCode;
  actionName: string;
  displayOrder: number;
}

/** The catalog grouped by module, for rendering the Role Setup permission matrix one row per module. */
export interface PermissionModuleGroup {
  moduleCode: string;
  moduleName: string;
  actions: PermissionCatalogItem[];
}

/** id/code/name option, for the User Master role picker - active roles visible to one organization
 * (system roles plus that organization's own custom roles). */
export interface RoleOption {
  id: string;
  roleCode: string;
  roleName: string;
}
