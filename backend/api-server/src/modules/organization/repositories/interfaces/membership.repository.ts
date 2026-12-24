import type { MembershipStatus, UserOrganizationMembership, UserTenantMembership } from '../../models/membership.model';

export interface MembershipRepository {
  createTenantMembership(userId: string, tenantId: string): Promise<UserTenantMembership>;
  createOrganizationMembership(
    userId: string,
    organizationId: string,
    roleId: string,
    employeeId: string | null,
  ): Promise<UserOrganizationMembership>;
  updateMembershipRole(organizationId: string, userId: string, roleId: string): Promise<UserOrganizationMembership | null>;
  updateMembershipStatus(organizationId: string, userId: string, status: MembershipStatus): Promise<UserOrganizationMembership | null>;
  updateMembershipEmployee(organizationId: string, userId: string, employeeId: string | null): Promise<UserOrganizationMembership | null>;
}
