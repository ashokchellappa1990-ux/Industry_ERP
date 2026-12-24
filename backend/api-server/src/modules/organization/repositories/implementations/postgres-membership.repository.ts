import type { DatabaseClient } from '../../../../core/database/connection/database-client.interface';
import { queryExecutor } from '../../../../core/database/query-executor/query-executor';
import type { MembershipStatus, UserOrganizationMembership, UserTenantMembership } from '../../models/membership.model';
import { MembershipQueries } from '../../queries/membership.queries';
import type { MembershipRepository } from '../interfaces/membership.repository';

interface UserTenantMembershipRow {
  id: string;
  user_id: string;
  tenant_id: string;
  membership_status: MembershipStatus;
  joined_at: Date;
}

interface UserOrganizationMembershipRow {
  id: string;
  user_id: string;
  organization_id: string;
  tenant_id: string;
  role_id: string;
  employee_id: string | null;
  membership_status: MembershipStatus;
  joined_at: Date;
}

export class PostgresMembershipRepository implements MembershipRepository {
  constructor(private readonly db: DatabaseClient) {}

  async createTenantMembership(userId: string, tenantId: string): Promise<UserTenantMembership> {
    const result = await this.db.query<UserTenantMembershipRow>(MembershipQueries.createTenantMembership, [userId, tenantId]);
    const row = result.rows[0];
    return {
      id: row.id,
      userId: row.user_id,
      tenantId: row.tenant_id,
      membershipStatus: row.membership_status,
      joinedAt: row.joined_at,
    };
  }

  async createOrganizationMembership(
    userId: string,
    organizationId: string,
    roleId: string,
    employeeId: string | null,
  ): Promise<UserOrganizationMembership> {
    const result = await this.db.query<UserOrganizationMembershipRow>(MembershipQueries.createOrganizationMembership, [
      userId,
      organizationId,
      roleId,
      employeeId,
    ]);
    const row = result.rows[0];
    return this.mapRowToOrganizationMembership(row);
  }

  async updateMembershipRole(organizationId: string, userId: string, roleId: string): Promise<UserOrganizationMembership | null> {
    const result = await this.db.query<UserOrganizationMembershipRow>(MembershipQueries.updateMembershipRole, [organizationId, userId, roleId]);
    return result.rows[0] ? this.mapRowToOrganizationMembership(result.rows[0]) : null;
  }

  async updateMembershipStatus(organizationId: string, userId: string, status: MembershipStatus): Promise<UserOrganizationMembership | null> {
    const result = await this.db.query<UserOrganizationMembershipRow>(MembershipQueries.updateMembershipStatus, [organizationId, userId, status]);
    return result.rows[0] ? this.mapRowToOrganizationMembership(result.rows[0]) : null;
  }

  async updateMembershipEmployee(organizationId: string, userId: string, employeeId: string | null): Promise<UserOrganizationMembership | null> {
    const result = await this.db.query<UserOrganizationMembershipRow>(MembershipQueries.updateMembershipEmployee, [
      organizationId,
      userId,
      employeeId,
    ]);
    return result.rows[0] ? this.mapRowToOrganizationMembership(result.rows[0]) : null;
  }

  private mapRowToOrganizationMembership(row: UserOrganizationMembershipRow): UserOrganizationMembership {
    return {
      id: row.id,
      userId: row.user_id,
      organizationId: row.organization_id,
      tenantId: row.tenant_id,
      roleId: row.role_id,
      employeeId: row.employee_id,
      membershipStatus: row.membership_status,
      joinedAt: row.joined_at,
    };
  }
}

export const membershipRepository: MembershipRepository = new PostgresMembershipRepository(queryExecutor);
