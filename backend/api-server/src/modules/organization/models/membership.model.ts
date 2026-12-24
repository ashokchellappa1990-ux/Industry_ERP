export type MembershipStatus = 'invited' | 'active' | 'suspended' | 'removed';

export interface UserTenantMembership {
  id: string;
  userId: string;
  tenantId: string;
  membershipStatus: MembershipStatus;
  joinedAt: Date;
}

export interface UserOrganizationMembership {
  id: string;
  userId: string;
  organizationId: string;
  tenantId: string;
  roleId: string;
  /** Optional link to this organization's employee record for this user - see
   * `employees` table's own comment. Set via User Master, never required. */
  employeeId: string | null;
  membershipStatus: MembershipStatus;
  joinedAt: Date;
}
