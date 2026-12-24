import type { EmployeeStatus } from '../../../employee-management/models/employee.model';
import type { OrganizationStatus } from '../../../organization/models/organization.model';
import type { RoleStatus } from '../../../role-management/models/role.model';
import type { UserListItem, UserListQuery, UserListResult, UserSummaryCounts } from '../../models/user-management.model';
import type { UserViewDetail } from '../../types/user-management.types';

export interface AccessibleOrganization {
  id: string;
  organizationCode: string;
  organizationName: string;
  organizationStatus: OrganizationStatus;
  tenantId: string;
}

export interface RoleScopeCheck {
  id: string;
  organizationId: string | null;
  roleStatus: RoleStatus;
}

export interface EmployeeScopeCheck {
  id: string;
  organizationId: string;
  employeeStatus: EmployeeStatus;
}

export interface UserManagementRepository {
  findAccessibleOrganizationForUser(organizationId: string, userId: string): Promise<AccessibleOrganization | null>;
  findRoleScopeCheckById(roleId: string): Promise<RoleScopeCheck | null>;
  findEmployeeScopeCheckById(employeeId: string): Promise<EmployeeScopeCheck | null>;
  list(userId: string, query: UserListQuery): Promise<UserListResult>;
  summaryCounts(userId: string): Promise<UserSummaryCounts>;
  findListItemById(userId: string, organizationId: string): Promise<UserListItem | null>;
  findDetailByIdForUser(targetUserId: string, callerUserId: string): Promise<UserViewDetail | null>;
}
