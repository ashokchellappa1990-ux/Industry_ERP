// Dynamic ORDER BY is built from USER_LIST_SORTABLE_COLUMNS (a fixed, code-defined allowlist in
// user-management.model.ts) - never from raw user input - per AGENTS.md's SQL safety rule. Every
// filter value itself is still a bound parameter.
//
// A user has no organization_id column of its own (identity is global, per migration 001's own
// comment) - the link to an organization is user_organization_memberships, one row per user today
// (no invite flow exists to create a second). uom_access is the same "is the caller a member of
// this row's organization" join every other org-scoped module's list query already uses (see
// discount.queries.ts) - here applied to uom.organization_id instead of a direct column.

const USER_LIST_SELECT = `
  SELECT
    u.id, u.username, u.full_name, u.email, u.mobile_number,
    uom.organization_id, o.organization_name, o.organization_code,
    uom.role_id, r.role_code, r.role_name, uom.membership_status AS user_status, u.created_at,
    uom.employee_id, e.employee_code, e.full_name AS employee_full_name
  FROM users u
  JOIN user_organization_memberships uom ON uom.user_id = u.id
  JOIN organizations o ON o.id = uom.organization_id
  JOIN roles r ON r.id = uom.role_id
  LEFT JOIN employees e ON e.id = uom.employee_id
  JOIN user_organization_memberships uom_access ON uom_access.organization_id = uom.organization_id
  WHERE uom_access.user_id = $1
    AND uom_access.membership_status = 'active'
    AND ($2::text IS NULL OR u.username ILIKE $2 OR u.full_name ILIKE $2 OR u.email ILIKE $2)
    AND ($3::bigint IS NULL OR uom.organization_id = $3::bigint)
    AND ($4::bigint IS NULL OR uom.role_id = $4::bigint)
    AND ($5::varchar IS NULL OR uom.membership_status = $5::varchar)
    AND ($6::date IS NULL OR u.created_at::date >= $6::date)
    AND ($7::date IS NULL OR u.created_at::date <= $7::date)
`;

const USER_LIST_COUNT = `
  SELECT COUNT(*)::int AS total
  FROM users u
  JOIN user_organization_memberships uom ON uom.user_id = u.id
  JOIN organizations o ON o.id = uom.organization_id
  JOIN roles r ON r.id = uom.role_id
  JOIN user_organization_memberships uom_access ON uom_access.organization_id = uom.organization_id
  WHERE uom_access.user_id = $1
    AND uom_access.membership_status = 'active'
    AND ($2::text IS NULL OR u.username ILIKE $2 OR u.full_name ILIKE $2 OR u.email ILIKE $2)
    AND ($3::bigint IS NULL OR uom.organization_id = $3::bigint)
    AND ($4::bigint IS NULL OR uom.role_id = $4::bigint)
    AND ($5::varchar IS NULL OR uom.membership_status = $5::varchar)
    AND ($6::date IS NULL OR u.created_at::date >= $6::date)
    AND ($7::date IS NULL OR u.created_at::date <= $7::date)
`;

export const UserManagementQueries = {
  // orderByColumn/direction come only from the fixed allowlist, interpolated directly (not bound -
  // there is no $N for them); $8/$9 are the bound LIMIT/OFFSET values.
  list: (orderByColumn: string, direction: 'ASC' | 'DESC') => `
    ${USER_LIST_SELECT}
    ORDER BY ${orderByColumn} ${direction}, u.id ASC
    LIMIT $8 OFFSET $9
  `,
  count: USER_LIST_COUNT,
  summaryCounts: `
    SELECT
      COUNT(*)::int AS total,
      COUNT(*) FILTER (WHERE uom.membership_status = 'active')::int AS active,
      COUNT(*) FILTER (WHERE uom.membership_status = 'suspended')::int AS suspended
    FROM user_organization_memberships uom
    JOIN user_organization_memberships uom_access
      ON uom_access.organization_id = uom.organization_id
      AND uom_access.user_id = $1
      AND uom_access.membership_status = 'active'
  `,
  findListItemById: `
    SELECT
      u.id, u.username, u.full_name, u.email, u.mobile_number,
      uom.organization_id, o.organization_name, o.organization_code,
      uom.role_id, r.role_code, r.role_name, uom.membership_status AS user_status, u.created_at,
      uom.employee_id, e.employee_code, e.full_name AS employee_full_name
    FROM users u
    JOIN user_organization_memberships uom ON uom.user_id = u.id
    JOIN organizations o ON o.id = uom.organization_id
    JOIN roles r ON r.id = uom.role_id
    LEFT JOIN employees e ON e.id = uom.employee_id
    WHERE u.id = $1 AND uom.organization_id = $2
  `,
  // Authorization check used before any read/write on a specific user id: is the target user a
  // member of an organization the caller also has an active membership in? Fully name-resolved,
  // since this one row backs both the Edit and the View page (no address/hierarchy to additionally
  // resolve, unlike Employee).
  findDetailByIdForUser: `
    SELECT
      u.id, u.username, u.full_name, u.email, u.mobile_number,
      uom.organization_id, o.organization_name, o.organization_code,
      uom.role_id, r.role_code, r.role_name, uom.membership_status AS user_status,
      u.created_at, u.updated_at,
      uom.employee_id, e.employee_code, e.full_name AS employee_full_name
    FROM users u
    JOIN user_organization_memberships uom ON uom.user_id = u.id
    JOIN organizations o ON o.id = uom.organization_id
    JOIN roles r ON r.id = uom.role_id
    LEFT JOIN employees e ON e.id = uom.employee_id
    JOIN user_organization_memberships uom_access ON uom_access.organization_id = uom.organization_id
    WHERE u.id = $1
      AND uom_access.user_id = $2
      AND uom_access.membership_status = 'active'
  `,
  // Authorization + business-rule check for user creation/edit: is this organization one the
  // caller actually has an active membership in, and what is its current status? Same convention
  // as discount.queries.ts/role.queries.ts, plus tenant_id - needed to create the new user's own
  // tenant membership (see organization-membership.service.ts's addMember).
  findAccessibleOrganizationForUser: `
    SELECT o.id, o.organization_code, o.organization_name, o.organization_status, o.tenant_id
    FROM organizations o
    JOIN user_organization_memberships uom ON uom.organization_id = o.id
    WHERE o.id = $1
      AND uom.user_id = $2
      AND uom.membership_status = 'active'
  `,
  // Role scope check for the chosen role: must be a system role (organization_id IS NULL) or
  // belong to the same organization, and must be active - same visibility rule as
  // role.queries.ts's own list query.
  findRoleScopeCheckById: `
    SELECT id, organization_id, role_status
    FROM roles
    WHERE id = $1
  `,
  // Employee scope check for the optional employee link: unlike roles, an employee always belongs
  // to exactly one organization (no "system" exception), and must be active.
  findEmployeeScopeCheckById: `
    SELECT id, organization_id, employee_status
    FROM employees
    WHERE id = $1
  `,
} as const;
