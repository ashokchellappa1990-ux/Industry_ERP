export const MembershipQueries = {
  createTenantMembership: `
    INSERT INTO user_tenant_memberships (user_id, tenant_id)
    VALUES ($1, $2)
    RETURNING id, user_id, tenant_id, membership_status, joined_at
  `,
  createOrganizationMembership: `
    INSERT INTO user_organization_memberships (user_id, organization_id, role_id, employee_id)
    VALUES ($1, $2, $3, $4)
    RETURNING id, user_id, organization_id, tenant_id, role_id, employee_id, membership_status, joined_at
  `,
  updateMembershipRole: `
    UPDATE user_organization_memberships
    SET role_id = $3, updated_at = CURRENT_TIMESTAMP
    WHERE organization_id = $1 AND user_id = $2
    RETURNING id, user_id, organization_id, tenant_id, role_id, employee_id, membership_status, joined_at
  `,
  updateMembershipStatus: `
    UPDATE user_organization_memberships
    SET membership_status = $3, updated_at = CURRENT_TIMESTAMP
    WHERE organization_id = $1 AND user_id = $2
    RETURNING id, user_id, organization_id, tenant_id, role_id, employee_id, membership_status, joined_at
  `,
  updateMembershipEmployee: `
    UPDATE user_organization_memberships
    SET employee_id = $3, updated_at = CURRENT_TIMESTAMP
    WHERE organization_id = $1 AND user_id = $2
    RETURNING id, user_id, organization_id, tenant_id, role_id, employee_id, membership_status, joined_at
  `,
} as const;
