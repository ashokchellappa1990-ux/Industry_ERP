// Dynamic ORDER BY is built from ROLE_LIST_SORTABLE_COLUMNS (a fixed, code-defined allowlist in
// role.model.ts) - never from raw user input - per AGENTS.md's SQL safety rule. Every filter value
// itself is still a bound parameter.
//
// Visibility rule used by every query below: a system role (organization_id IS NULL, e.g. ADMIN/
// MEMBER) is visible to everyone; a custom role is only visible to users with an active
// membership in its owning organization - the same "uom_access" inline-join convention every
// other org-scoped module (see discount.queries.ts) already uses for organization access, just
// made conditional since roles can also be organization-less.

const ROLE_LIST_SELECT = `
  SELECT
    r.id, r.role_code, r.role_name, r.description,
    r.organization_id, o.organization_name, o.organization_code,
    r.is_system, r.role_status, r.created_at,
    (SELECT COUNT(*) FROM role_permissions rp WHERE rp.role_id = r.id)::int AS permission_count
  FROM roles r
  LEFT JOIN organizations o ON o.id = r.organization_id
  LEFT JOIN user_organization_memberships uom_access
    ON uom_access.organization_id = r.organization_id
    AND uom_access.user_id = $1
    AND uom_access.membership_status = 'active'
  WHERE (r.organization_id IS NULL OR uom_access.user_id IS NOT NULL)
    AND ($2::text IS NULL OR r.role_code ILIKE $2 OR r.role_name ILIKE $2 OR o.organization_name ILIKE $2)
    AND ($3::bigint IS NULL OR r.organization_id = $3::bigint OR r.organization_id IS NULL)
    AND ($4::varchar IS NULL OR r.role_status = $4::varchar)
    AND ($5::date IS NULL OR r.created_at::date >= $5::date)
    AND ($6::date IS NULL OR r.created_at::date <= $6::date)
`;

const ROLE_LIST_COUNT = `
  SELECT COUNT(*)::int AS total
  FROM roles r
  LEFT JOIN organizations o ON o.id = r.organization_id
  LEFT JOIN user_organization_memberships uom_access
    ON uom_access.organization_id = r.organization_id
    AND uom_access.user_id = $1
    AND uom_access.membership_status = 'active'
  WHERE (r.organization_id IS NULL OR uom_access.user_id IS NOT NULL)
    AND ($2::text IS NULL OR r.role_code ILIKE $2 OR r.role_name ILIKE $2 OR o.organization_name ILIKE $2)
    AND ($3::bigint IS NULL OR r.organization_id = $3::bigint OR r.organization_id IS NULL)
    AND ($4::varchar IS NULL OR r.role_status = $4::varchar)
    AND ($5::date IS NULL OR r.created_at::date >= $5::date)
    AND ($6::date IS NULL OR r.created_at::date <= $6::date)
`;

const ROLE_COLUMNS = `
  id, organization_id, tenant_id, role_code, role_name, description, is_system, role_status,
  created_by, updated_by, created_at, updated_at
`;

export const RoleQueries = {
  // orderByColumn/direction come only from the fixed allowlist, interpolated directly (not bound -
  // there is no $N for them); $7/$8 are the bound LIMIT/OFFSET values.
  list: (orderByColumn: string, direction: 'ASC' | 'DESC') => `
    ${ROLE_LIST_SELECT}
    ORDER BY ${orderByColumn} ${direction}, r.id ASC
    LIMIT $7 OFFSET $8
  `,
  count: ROLE_LIST_COUNT,
  summaryCounts: `
    SELECT
      COUNT(*)::int AS total,
      COUNT(*) FILTER (WHERE r.role_status = 'active')::int AS active,
      COUNT(*) FILTER (WHERE r.role_status = 'inactive')::int AS inactive
    FROM roles r
    LEFT JOIN user_organization_memberships uom_access
      ON uom_access.organization_id = r.organization_id
      AND uom_access.user_id = $1
      AND uom_access.membership_status = 'active'
    WHERE (r.organization_id IS NULL OR uom_access.user_id IS NOT NULL)
  `,
  create: `
    INSERT INTO roles (organization_id, role_code, role_name, description, is_system, created_by, updated_by)
    VALUES ($1, $2, $3, $4, FALSE, $5, $5)
    RETURNING ${ROLE_COLUMNS}
  `,
  // is_system = FALSE in the WHERE clause is a defense-in-depth guard: the service layer already
  // rejects edits to system roles before this query ever runs, but the query itself never allows
  // one to be mutated either way.
  update: `
    UPDATE roles
    SET organization_id = $2, role_code = $3, role_name = $4, description = $5, role_status = $6,
      updated_by = $7, updated_at = CURRENT_TIMESTAMP
    WHERE id = $1 AND is_system = FALSE
    RETURNING ${ROLE_COLUMNS}
  `,
  updateStatus: `
    UPDATE roles
    SET role_status = $2, updated_by = $3, updated_at = CURRENT_TIMESTAMP
    WHERE id = $1 AND is_system = FALSE
    RETURNING ${ROLE_COLUMNS}
  `,
  findListItemById: `
    SELECT
      r.id, r.role_code, r.role_name, r.description,
      r.organization_id, o.organization_name, o.organization_code,
      r.is_system, r.role_status, r.created_at,
      (SELECT COUNT(*) FROM role_permissions rp WHERE rp.role_id = r.id)::int AS permission_count
    FROM roles r
    LEFT JOIN organizations o ON o.id = r.organization_id
    WHERE r.id = $1
  `,
  findById: `
    SELECT ${ROLE_COLUMNS}
    FROM roles
    WHERE id = $1
  `,
  // Authorization check: is the role a system role (visible to everyone), or a custom role owned
  // by an organization the user has an active membership in? Used before any read/write on a
  // specific role id.
  findByIdForUser: `
    SELECT r.id, r.organization_id, r.tenant_id, r.role_code, r.role_name, r.description,
      r.is_system, r.role_status, r.created_by, r.updated_by, r.created_at, r.updated_at
    FROM roles r
    WHERE r.id = $1
      AND (
        r.organization_id IS NULL
        OR r.organization_id IN (
          SELECT uom.organization_id FROM user_organization_memberships uom
          WHERE uom.user_id = $2 AND uom.membership_status = 'active'
        )
      )
  `,
  // Authorization + business-rule check for role creation/edit: is this organization one the user
  // actually has an active membership in, and what is its current status? Same convention as
  // discount.queries.ts's findAccessibleOrganizationForUser.
  findAccessibleOrganizationForUser: `
    SELECT o.id, o.organization_code, o.organization_name, o.organization_status
    FROM organizations o
    JOIN user_organization_memberships uom ON uom.organization_id = o.id
    WHERE o.id = $1
      AND uom.user_id = $2
      AND uom.membership_status = 'active'
  `,
  listPermissionCatalog: `
    SELECT id, module_code, module_name, action_code, action_name, display_order
    FROM permissions
    ORDER BY module_code, display_order
  `,
  getRolePermissionIds: `
    SELECT permission_id
    FROM role_permissions
    WHERE role_id = $1
  `,
  deleteRolePermissions: `
    DELETE FROM role_permissions
    WHERE role_id = $1
  `,
  insertRolePermission: `
    INSERT INTO role_permissions (role_id, permission_id)
    VALUES ($1, $2)
    ON CONFLICT (role_id, permission_id) DO NOTHING
  `,
  // Options for the User Master role picker - active roles visible to one organization (system
  // roles, visible to everyone, plus that organization's own custom roles), same visibility rule
  // as the list query above.
  listOptions: `
    SELECT r.id, r.role_code, r.role_name
    FROM roles r
    LEFT JOIN user_organization_memberships uom_access
      ON uom_access.organization_id = r.organization_id
      AND uom_access.user_id = $1
      AND uom_access.membership_status = 'active'
    WHERE (r.organization_id IS NULL OR uom_access.user_id IS NOT NULL)
      AND (r.organization_id = $2::bigint OR r.organization_id IS NULL)
      AND r.role_status = 'active'
    ORDER BY (r.organization_id IS NULL) DESC, r.role_name ASC
  `,
} as const;
