import type { DatabaseClient } from '../../../../core/database/connection/database-client.interface';
import { queryExecutor } from '../../../../core/database/query-executor/query-executor';
import type { EmployeeStatus } from '../../../employee-management/models/employee.model';
import type { OrganizationStatus } from '../../../organization/models/organization.model';
import type { RoleStatus } from '../../../role-management/models/role.model';
import {
  USER_LIST_SORTABLE_COLUMNS,
  type UserListItem,
  type UserListQuery,
  type UserListResult,
  type UserStatus,
  type UserSummaryCounts,
} from '../../models/user-management.model';
import type { UserViewDetail } from '../../types/user-management.types';
import { UserManagementQueries } from '../../queries/user-management.queries';
import type { AccessibleOrganization, EmployeeScopeCheck, RoleScopeCheck, UserManagementRepository } from '../interfaces/user-management.repository';

interface UserListRow {
  id: string;
  username: string;
  full_name: string;
  email: string | null;
  mobile_number: string;
  organization_id: string;
  organization_name: string;
  organization_code: string;
  role_id: string;
  role_code: string;
  role_name: string;
  user_status: UserStatus;
  created_at: Date;
  employee_id: string | null;
  employee_code: string | null;
  employee_full_name: string | null;
}

interface UserDetailRow extends UserListRow {
  updated_at: Date;
}

function mapRowToListItem(row: UserListRow): UserListItem {
  return {
    id: row.id,
    username: row.username,
    fullName: row.full_name,
    email: row.email,
    mobileNumber: row.mobile_number,
    organizationId: row.organization_id,
    organizationName: row.organization_name,
    organizationCode: row.organization_code,
    roleId: row.role_id,
    roleCode: row.role_code,
    roleName: row.role_name,
    employeeId: row.employee_id,
    employeeCode: row.employee_code,
    employeeFullName: row.employee_full_name,
    userStatus: row.user_status,
    createdAt: row.created_at,
  };
}

function mapRowToDetail(row: UserDetailRow): UserViewDetail {
  return {
    id: row.id,
    organizationId: row.organization_id,
    organizationName: row.organization_name,
    organizationCode: row.organization_code,
    username: row.username,
    fullName: row.full_name,
    email: row.email ?? '',
    mobileNumber: row.mobile_number,
    roleId: row.role_id,
    roleCode: row.role_code,
    roleName: row.role_name,
    employeeId: row.employee_id,
    employeeCode: row.employee_code,
    employeeFullName: row.employee_full_name,
    userStatus: row.user_status,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export class PostgresUserManagementRepository implements UserManagementRepository {
  constructor(private readonly db: DatabaseClient) {}

  async findAccessibleOrganizationForUser(organizationId: string, userId: string): Promise<AccessibleOrganization | null> {
    const result = await this.db.query<{
      id: string;
      organization_code: string;
      organization_name: string;
      organization_status: OrganizationStatus;
      tenant_id: string;
    }>(UserManagementQueries.findAccessibleOrganizationForUser, [organizationId, userId]);
    const row = result.rows[0];
    if (!row) return null;
    return {
      id: row.id,
      organizationCode: row.organization_code,
      organizationName: row.organization_name,
      organizationStatus: row.organization_status,
      tenantId: row.tenant_id,
    };
  }

  async findRoleScopeCheckById(roleId: string): Promise<RoleScopeCheck | null> {
    const result = await this.db.query<{ id: string; organization_id: string | null; role_status: RoleStatus }>(
      UserManagementQueries.findRoleScopeCheckById,
      [roleId],
    );
    const row = result.rows[0];
    if (!row) return null;
    return { id: row.id, organizationId: row.organization_id, roleStatus: row.role_status };
  }

  async findEmployeeScopeCheckById(employeeId: string): Promise<EmployeeScopeCheck | null> {
    const result = await this.db.query<{ id: string; organization_id: string; employee_status: EmployeeStatus }>(
      UserManagementQueries.findEmployeeScopeCheckById,
      [employeeId],
    );
    const row = result.rows[0];
    if (!row) return null;
    return { id: row.id, organizationId: row.organization_id, employeeStatus: row.employee_status };
  }

  async list(userId: string, query: UserListQuery): Promise<UserListResult> {
    const { filters, sortColumn, sortDirection, page, pageSize } = query;
    const orderByColumn = USER_LIST_SORTABLE_COLUMNS[sortColumn];
    const direction = sortDirection === 'desc' ? 'DESC' : 'ASC';
    const offset = (page - 1) * pageSize;

    const params = [
      userId,
      filters.search ? `%${filters.search}%` : null,
      filters.organizationId ?? null,
      filters.roleId ?? null,
      filters.userStatus ?? null,
      filters.createdAtFrom ?? null,
      filters.createdAtTo ?? null,
    ];

    const [listResult, countResult] = await Promise.all([
      this.db.query<UserListRow>(UserManagementQueries.list(orderByColumn, direction), [...params, pageSize, offset]),
      this.db.query<{ total: number }>(UserManagementQueries.count, params),
    ]);

    return {
      items: listResult.rows.map(mapRowToListItem),
      totalCount: countResult.rows[0]?.total ?? 0,
    };
  }

  async summaryCounts(userId: string): Promise<UserSummaryCounts> {
    const result = await this.db.query<{ total: number; active: number; suspended: number }>(UserManagementQueries.summaryCounts, [userId]);
    const row = result.rows[0];
    return { total: row?.total ?? 0, active: row?.active ?? 0, suspended: row?.suspended ?? 0 };
  }

  async findListItemById(userId: string, organizationId: string): Promise<UserListItem | null> {
    const result = await this.db.query<UserListRow>(UserManagementQueries.findListItemById, [userId, organizationId]);
    return result.rows[0] ? mapRowToListItem(result.rows[0]) : null;
  }

  async findDetailByIdForUser(targetUserId: string, callerUserId: string): Promise<UserViewDetail | null> {
    const result = await this.db.query<UserDetailRow>(UserManagementQueries.findDetailByIdForUser, [targetUserId, callerUserId]);
    return result.rows[0] ? mapRowToDetail(result.rows[0]) : null;
  }
}

export const userManagementRepository: UserManagementRepository = new PostgresUserManagementRepository(queryExecutor);
