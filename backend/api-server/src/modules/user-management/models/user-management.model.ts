/** The only two membership states this module ever sets or filters on - 'invited'/'removed'
 * (the other two values `user_organization_memberships.membership_status` allows) are reserved for
 * a future invite/offboarding flow that doesn't exist yet. */
export type UserStatus = 'active' | 'suspended';

/** A user row for the User Master list page, with the organization and role resolved for display.
 * employeeId/employeeCode/employeeFullName are null when this user has no linked employee record -
 * the link is optional. */
export interface UserListItem {
  id: string;
  username: string;
  fullName: string;
  email: string | null;
  mobileNumber: string;
  organizationId: string;
  organizationName: string;
  organizationCode: string;
  roleId: string;
  roleCode: string;
  roleName: string;
  employeeId: string | null;
  employeeCode: string | null;
  employeeFullName: string | null;
  userStatus: UserStatus;
  createdAt: Date;
}

export interface UserListFilters {
  search?: string;
  organizationId?: string;
  roleId?: string;
  userStatus?: UserStatus;
  createdAtFrom?: string;
  createdAtTo?: string;
}

export const USER_LIST_SORTABLE_COLUMNS = {
  username: 'u.username',
  fullName: 'u.full_name',
  organizationName: 'o.organization_name',
  roleName: 'r.role_name',
  userStatus: 'uom.membership_status',
  createdAt: 'u.created_at',
} as const;

export type UserListSortColumn = keyof typeof USER_LIST_SORTABLE_COLUMNS;

export interface UserListQuery {
  filters: UserListFilters;
  sortColumn: UserListSortColumn;
  sortDirection: 'asc' | 'desc';
  page: number;
  pageSize: number;
}

export interface UserListResult {
  items: UserListItem[];
  totalCount: number;
}

export interface UserSummaryCounts {
  total: number;
  active: number;
  suspended: number;
}
