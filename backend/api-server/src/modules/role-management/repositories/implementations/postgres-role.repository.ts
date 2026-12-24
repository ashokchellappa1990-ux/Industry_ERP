import type { DatabaseClient } from '../../../../core/database/connection/database-client.interface';
import { queryExecutor } from '../../../../core/database/query-executor/query-executor';
import type { OrganizationStatus } from '../../../organization/models/organization.model';
import {
  ROLE_LIST_SORTABLE_COLUMNS,
  type PermissionActionCode,
  type PermissionCatalogItem,
  type Role,
  type RoleListItem,
  type RoleListQuery,
  type RoleListResult,
  type RoleOption,
  type RoleStatus,
  type RoleSummaryCounts,
} from '../../models/role.model';
import { RoleQueries } from '../../queries/role.queries';
import type {
  AccessibleOrganization,
  CreateRoleRow,
  RoleManagementRepository,
  UpdateRoleRow,
} from '../interfaces/role.repository';

interface RoleRow {
  id: string;
  organization_id: string | null;
  tenant_id: string | null;
  role_code: string;
  role_name: string;
  description: string | null;
  is_system: boolean;
  role_status: RoleStatus;
  created_by: string | null;
  updated_by: string | null;
  created_at: Date;
  updated_at: Date;
}

interface RoleListRow {
  id: string;
  role_code: string;
  role_name: string;
  description: string | null;
  organization_id: string | null;
  organization_name: string | null;
  organization_code: string | null;
  is_system: boolean;
  role_status: RoleStatus;
  permission_count: number;
  created_at: Date;
}

function mapRowToRole(row: RoleRow): Role {
  return {
    id: row.id,
    organizationId: row.organization_id,
    tenantId: row.tenant_id,
    roleCode: row.role_code,
    roleName: row.role_name,
    description: row.description,
    isSystem: row.is_system,
    roleStatus: row.role_status,
    createdBy: row.created_by,
    updatedBy: row.updated_by,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function mapRowToListItem(row: RoleListRow): RoleListItem {
  return {
    id: row.id,
    roleCode: row.role_code,
    roleName: row.role_name,
    description: row.description,
    organizationId: row.organization_id,
    organizationName: row.organization_name,
    organizationCode: row.organization_code,
    isSystem: row.is_system,
    roleStatus: row.role_status,
    permissionCount: row.permission_count,
    createdAt: row.created_at,
  };
}

export class PostgresRoleManagementRepository implements RoleManagementRepository {
  constructor(private readonly db: DatabaseClient) {}

  async findAccessibleOrganizationForUser(organizationId: string, userId: string): Promise<AccessibleOrganization | null> {
    const result = await this.db.query<{ id: string; organization_code: string; organization_name: string; organization_status: OrganizationStatus }>(
      RoleQueries.findAccessibleOrganizationForUser,
      [organizationId, userId],
    );
    const row = result.rows[0];
    if (!row) return null;
    return { id: row.id, organizationCode: row.organization_code, organizationName: row.organization_name, organizationStatus: row.organization_status };
  }

  async list(userId: string, query: RoleListQuery): Promise<RoleListResult> {
    const { filters, sortColumn, sortDirection, page, pageSize } = query;
    const orderByColumn = ROLE_LIST_SORTABLE_COLUMNS[sortColumn];
    const direction = sortDirection === 'desc' ? 'DESC' : 'ASC';
    const offset = (page - 1) * pageSize;

    const params = [
      userId,
      filters.search ? `%${filters.search}%` : null,
      filters.organizationId ?? null,
      filters.roleStatus ?? null,
      filters.createdAtFrom ?? null,
      filters.createdAtTo ?? null,
    ];

    const [listResult, countResult] = await Promise.all([
      this.db.query<RoleListRow>(RoleQueries.list(orderByColumn, direction), [...params, pageSize, offset]),
      this.db.query<{ total: number }>(RoleQueries.count, params),
    ]);

    return {
      items: listResult.rows.map(mapRowToListItem),
      totalCount: countResult.rows[0]?.total ?? 0,
    };
  }

  async summaryCounts(userId: string): Promise<RoleSummaryCounts> {
    const result = await this.db.query<{ total: number; active: number; inactive: number }>(RoleQueries.summaryCounts, [userId]);
    const row = result.rows[0];
    return { total: row?.total ?? 0, active: row?.active ?? 0, inactive: row?.inactive ?? 0 };
  }

  async listOptions(userId: string, organizationId: string): Promise<RoleOption[]> {
    const result = await this.db.query<{ id: string; role_code: string; role_name: string }>(RoleQueries.listOptions, [userId, organizationId]);
    return result.rows.map((row) => ({ id: row.id, roleCode: row.role_code, roleName: row.role_name }));
  }

  async listPermissionCatalog(): Promise<PermissionCatalogItem[]> {
    const result = await this.db.query<{
      id: string;
      module_code: string;
      module_name: string;
      action_code: PermissionActionCode;
      action_name: string;
      display_order: number;
    }>(RoleQueries.listPermissionCatalog, []);

    return result.rows.map((row) => ({
      id: row.id,
      moduleCode: row.module_code,
      moduleName: row.module_name,
      actionCode: row.action_code,
      actionName: row.action_name,
      displayOrder: row.display_order,
    }));
  }

  async getRolePermissionIds(roleId: string): Promise<string[]> {
    const result = await this.db.query<{ permission_id: string }>(RoleQueries.getRolePermissionIds, [roleId]);
    return result.rows.map((row) => row.permission_id);
  }

  async deleteRolePermissions(roleId: string): Promise<void> {
    await this.db.query(RoleQueries.deleteRolePermissions, [roleId]);
  }

  async insertRolePermission(roleId: string, permissionId: string): Promise<void> {
    await this.db.query(RoleQueries.insertRolePermission, [roleId, permissionId]);
  }

  async create(input: CreateRoleRow, createdBy: string): Promise<Role> {
    const result = await this.db.query<RoleRow>(RoleQueries.create, [
      input.organizationId,
      input.roleCode,
      input.roleName,
      input.description ?? null,
      createdBy,
    ]);
    return mapRowToRole(result.rows[0]);
  }

  async update(roleId: string, input: UpdateRoleRow, updatedBy: string): Promise<Role | null> {
    const result = await this.db.query<RoleRow>(RoleQueries.update, [
      roleId,
      input.organizationId,
      input.roleCode,
      input.roleName,
      input.description ?? null,
      input.roleStatus,
      updatedBy,
    ]);
    return result.rows[0] ? mapRowToRole(result.rows[0]) : null;
  }

  async updateStatus(roleId: string, status: RoleStatus, updatedBy: string): Promise<Role | null> {
    const result = await this.db.query<RoleRow>(RoleQueries.updateStatus, [roleId, status, updatedBy]);
    return result.rows[0] ? mapRowToRole(result.rows[0]) : null;
  }

  async findById(roleId: string): Promise<Role | null> {
    const result = await this.db.query<RoleRow>(RoleQueries.findById, [roleId]);
    return result.rows[0] ? mapRowToRole(result.rows[0]) : null;
  }

  async findListItemById(roleId: string): Promise<RoleListItem | null> {
    const result = await this.db.query<RoleListRow>(RoleQueries.findListItemById, [roleId]);
    return result.rows[0] ? mapRowToListItem(result.rows[0]) : null;
  }

  async findByIdForUser(roleId: string, userId: string): Promise<Role | null> {
    const result = await this.db.query<RoleRow>(RoleQueries.findByIdForUser, [roleId, userId]);
    return result.rows[0] ? mapRowToRole(result.rows[0]) : null;
  }
}

export const roleManagementRepository: RoleManagementRepository = new PostgresRoleManagementRepository(queryExecutor);
