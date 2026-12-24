export type UserStatus = 'active' | 'suspended';

export interface CreateUserRequest {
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

export interface UpdateUserRequest {
  organizationId: string;
  fullName: string;
  email: string;
  mobileNumber: string;
  roleId: string;
  userStatus?: UserStatus;
  employeeId?: string;
}

/** Full editable detail for the User Setup form's edit mode. */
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

/** Fully name-resolved, read-only user detail - everything the View page shows. */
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
  createdAt: string;
  updatedAt: string;
}

/** A user row for the User Master list page. employeeId/employeeCode/employeeFullName are null
 * when this user has no linked employee record - the link is optional. */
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
  createdAt: string;
}

export interface UserListFilters {
  search?: string;
  organizationId?: string;
  roleId?: string;
  userStatus?: UserStatus;
  createdAtFrom?: string;
  createdAtTo?: string;
}

export type UserListSortColumn = 'username' | 'fullName' | 'organizationName' | 'roleName' | 'userStatus' | 'createdAt';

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
