export const TenantQueries = {
  create: `
    INSERT INTO tenants (tenant_code, tenant_name)
    VALUES ($1, $2)
    RETURNING id, tenant_code, tenant_name, tenant_status, created_at, updated_at
  `,
  findForUser: `
    SELECT t.id, t.tenant_code, t.tenant_name, t.tenant_status, t.created_at, t.updated_at
    FROM tenants t
    JOIN user_tenant_memberships utm ON utm.tenant_id = t.id
    WHERE utm.user_id = $1
    ORDER BY t.created_at ASC
    LIMIT 1
  `,
} as const;
