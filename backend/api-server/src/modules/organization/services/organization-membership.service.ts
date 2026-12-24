import type { DatabaseClient } from '../../../core/database/connection/database-client.interface';
import type { MembershipStatus, UserOrganizationMembership } from '../models/membership.model';
import { PostgresMembershipRepository } from '../repositories/implementations/postgres-membership.repository';

/** Organization/tenant membership writes for callers outside this module (today: User Master
 * adding a new user to an existing organization). `organization-setup.service.ts` keeps its own
 * inline membership calls for the one-shot "create org + make the creating user ADMIN" flow -
 * this service is for every membership write that happens afterwards, against an organization
 * that already exists. Per AGENTS.md rule 5, callers use this service, never
 * `postgres-membership.repository.ts` directly. */
export class OrganizationMembershipService {
  async addMember(
    db: DatabaseClient,
    userId: string,
    organizationId: string,
    tenantId: string,
    roleId: string,
    employeeId: string | null = null,
  ): Promise<UserOrganizationMembership> {
    const membershipRepository = new PostgresMembershipRepository(db);

    await membershipRepository.createTenantMembership(userId, tenantId);
    return membershipRepository.createOrganizationMembership(userId, organizationId, roleId, employeeId);
  }

  async updateMemberRole(db: DatabaseClient, organizationId: string, userId: string, roleId: string): Promise<UserOrganizationMembership | null> {
    const membershipRepository = new PostgresMembershipRepository(db);
    return membershipRepository.updateMembershipRole(organizationId, userId, roleId);
  }

  async updateMemberStatus(db: DatabaseClient, organizationId: string, userId: string, status: MembershipStatus): Promise<UserOrganizationMembership | null> {
    const membershipRepository = new PostgresMembershipRepository(db);
    return membershipRepository.updateMembershipStatus(organizationId, userId, status);
  }

  async updateMemberEmployee(
    db: DatabaseClient,
    organizationId: string,
    userId: string,
    employeeId: string | null,
  ): Promise<UserOrganizationMembership | null> {
    const membershipRepository = new PostgresMembershipRepository(db);
    return membershipRepository.updateMembershipEmployee(organizationId, userId, employeeId);
  }
}

export const organizationMembershipService = new OrganizationMembershipService();
