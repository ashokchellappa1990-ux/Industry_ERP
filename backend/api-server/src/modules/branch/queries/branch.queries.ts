// Dynamic ORDER BY is built from BRANCH_LIST_SORTABLE_COLUMNS (a fixed, code-defined allowlist in
// branch.model.ts) - never from raw user input - per AGENTS.md's SQL safety rule. Every filter
// value itself is still a bound parameter.

// Every branch is guaranteed to have exactly one primary address and one primary contact row
// (enforced by branch.service.ts at creation/update time), so these are plain INNER JOINs, the
// same way organization.queries.ts joins its own primary contact.
const BRANCH_LIST_SELECT = `
  SELECT
    b.id, b.branch_code, b.branch_name, b.display_name,
    o.id AS organization_id, o.organization_name, o.organization_code,
    bet.master_name AS branch_entity_type_name,
    c.name AS country_name,
    state.master_name AS state_name,
    addr.district, addr.city, contact.contact_person, contact.mobile_number,
    b.is_primary_branch, b.branch_status, b.created_at
  FROM branches b
  JOIN organizations o ON o.id = b.organization_id
  JOIN common_masters bet ON bet.id = b.branch_entity_type_id
  JOIN addresses addr ON addr.branch_id = b.id AND addr.is_primary = true
  JOIN countries c ON c.iso2 = addr.country_code
  JOIN common_masters state ON state.id = addr.state_id
  JOIN contacts contact ON contact.branch_id = b.id AND contact.is_primary = true
  JOIN user_organization_memberships uom ON uom.organization_id = b.organization_id
  WHERE uom.user_id = $1
    AND uom.membership_status = 'active'
    AND ($2::text IS NULL OR
      b.branch_code ILIKE $2 OR b.branch_name ILIKE $2 OR b.display_name ILIKE $2 OR
      o.organization_name ILIKE $2 OR o.organization_code ILIKE $2 OR
      addr.city ILIKE $2 OR addr.district ILIKE $2)
    AND ($3::bigint IS NULL OR b.organization_id = $3::bigint)
    AND ($4::bigint IS NULL OR b.branch_entity_type_id = $4::bigint)
    AND ($5::varchar IS NULL OR addr.country_code = $5::varchar)
    AND ($6::bigint IS NULL OR addr.state_id = $6::bigint)
    AND ($7::varchar IS NULL OR addr.district ILIKE $7)
    AND ($8::varchar IS NULL OR b.branch_status = $8::varchar)
    AND ($9::boolean IS NULL OR b.is_primary_branch = $9::boolean)
    AND ($10::date IS NULL OR b.created_at::date >= $10::date)
    AND ($11::date IS NULL OR b.created_at::date <= $11::date)
`;

export const BranchQueries = {
  // $12 = sort fragment from the allowlist, $13/$14 = LIMIT/OFFSET supplied positionally.
  list: (orderByColumn: string, direction: 'ASC' | 'DESC') => `
    ${BRANCH_LIST_SELECT}
    ORDER BY ${orderByColumn} ${direction}, b.id ASC
    LIMIT $12 OFFSET $13
  `,
  count: `
    SELECT COUNT(*)::int AS total
    FROM branches b
    JOIN organizations o ON o.id = b.organization_id
    JOIN common_masters bet ON bet.id = b.branch_entity_type_id
    JOIN addresses addr ON addr.branch_id = b.id AND addr.is_primary = true
    JOIN countries c ON c.iso2 = addr.country_code
    JOIN common_masters state ON state.id = addr.state_id
    JOIN contacts contact ON contact.branch_id = b.id AND contact.is_primary = true
    JOIN user_organization_memberships uom ON uom.organization_id = b.organization_id
    WHERE uom.user_id = $1
      AND uom.membership_status = 'active'
      AND ($2::text IS NULL OR
        b.branch_code ILIKE $2 OR b.branch_name ILIKE $2 OR b.display_name ILIKE $2 OR
        o.organization_name ILIKE $2 OR o.organization_code ILIKE $2 OR
        addr.city ILIKE $2 OR addr.district ILIKE $2)
      AND ($3::bigint IS NULL OR b.organization_id = $3::bigint)
      AND ($4::bigint IS NULL OR b.branch_entity_type_id = $4::bigint)
      AND ($5::varchar IS NULL OR addr.country_code = $5::varchar)
      AND ($6::bigint IS NULL OR addr.state_id = $6::bigint)
      AND ($7::varchar IS NULL OR addr.district ILIKE $7)
      AND ($8::varchar IS NULL OR b.branch_status = $8::varchar)
      AND ($9::boolean IS NULL OR b.is_primary_branch = $9::boolean)
      AND ($10::date IS NULL OR b.created_at::date >= $10::date)
      AND ($11::date IS NULL OR b.created_at::date <= $11::date)
  `,
  summaryCounts: `
    SELECT
      COUNT(*)::int AS total,
      COUNT(*) FILTER (WHERE b.branch_status = 'active')::int AS active,
      COUNT(*) FILTER (WHERE b.branch_status = 'inactive')::int AS inactive
    FROM branches b
    JOIN user_organization_memberships uom ON uom.organization_id = b.organization_id
    WHERE uom.user_id = $1
      AND uom.membership_status = 'active'
  `,
  create: `
    INSERT INTO branches (
      organization_id, branch_entity_type_id, entity_nature_id, parent_branch_id, branch_name, branch_code,
      display_name, branch_description, effective_from, effective_to,
      is_primary_branch, remarks, created_by, updated_by
    )
    VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $13)
    RETURNING id, organization_id, tenant_id, branch_entity_type_id, entity_nature_id, parent_branch_id, branch_name, branch_code,
      display_name, branch_description, effective_from, effective_to,
      is_primary_branch, branch_status, remarks, created_by, updated_by, created_at, updated_at
  `,
  update: `
    UPDATE branches
    SET branch_entity_type_id = $2, entity_nature_id = $3, parent_branch_id = $4, branch_name = $5, branch_code = $6,
      display_name = $7, branch_description = $8, effective_from = $9, effective_to = $10,
      is_primary_branch = $11, branch_status = $12, remarks = $13,
      updated_by = $14, updated_at = CURRENT_TIMESTAMP
    WHERE id = $1
    RETURNING id, organization_id, tenant_id, branch_entity_type_id, entity_nature_id, parent_branch_id, branch_name, branch_code,
      display_name, branch_description, effective_from, effective_to,
      is_primary_branch, branch_status, remarks, created_by, updated_by, created_at, updated_at
  `,
  updateStatus: `
    UPDATE branches
    SET branch_status = $2, updated_by = $3, updated_at = CURRENT_TIMESTAMP
    WHERE id = $1
    RETURNING id, organization_id, tenant_id, branch_entity_type_id, entity_nature_id, parent_branch_id, branch_name, branch_code,
      display_name, branch_description, effective_from, effective_to,
      is_primary_branch, branch_status, remarks, created_by, updated_by, created_at, updated_at
  `,
  findListItemById: `
    SELECT
      b.id, b.branch_code, b.branch_name, b.display_name,
      o.id AS organization_id, o.organization_name, o.organization_code,
      bet.master_name AS branch_entity_type_name,
      c.name AS country_name,
      state.master_name AS state_name,
      addr.district, addr.city, contact.contact_person, contact.mobile_number,
      b.is_primary_branch, b.branch_status, b.created_at
    FROM branches b
    JOIN organizations o ON o.id = b.organization_id
    JOIN common_masters bet ON bet.id = b.branch_entity_type_id
    JOIN addresses addr ON addr.branch_id = b.id AND addr.is_primary = true
    JOIN countries c ON c.iso2 = addr.country_code
    JOIN common_masters state ON state.id = addr.state_id
    JOIN contacts contact ON contact.branch_id = b.id AND contact.is_primary = true
    WHERE b.id = $1
  `,
  findById: `
    SELECT id, organization_id, tenant_id, branch_entity_type_id, entity_nature_id, parent_branch_id, branch_name, branch_code,
      display_name, branch_description, effective_from, effective_to,
      is_primary_branch, branch_status, remarks, created_by, updated_by, created_at, updated_at
    FROM branches
    WHERE id = $1
  `,
  // Authorization check: is the branch's owning organization one the user has an active
  // membership in? Used before any read/write on a specific branch id.
  findByIdForUser: `
    SELECT b.id, b.organization_id, b.tenant_id, b.branch_entity_type_id, b.entity_nature_id, b.parent_branch_id, b.branch_name, b.branch_code,
      b.display_name, b.branch_description, b.effective_from, b.effective_to,
      b.is_primary_branch, b.branch_status, b.remarks, b.created_by, b.updated_by, b.created_at, b.updated_at
    FROM branches b
    JOIN user_organization_memberships uom ON uom.organization_id = b.organization_id
    WHERE b.id = $1
      AND uom.user_id = $2
      AND uom.membership_status = 'active'
  `,
  findActiveByOrganizationIdExcludingSelf: `
    SELECT id, branch_name, branch_code
    FROM branches
    WHERE organization_id = $1
      AND branch_status = 'active'
      AND ($2::bigint IS NULL OR id <> $2::bigint)
    ORDER BY branch_name ASC
  `,
  // Run before inserting/updating a branch with isPrimaryBranch = true, so the new primary
  // replaces the old one instead of being rejected by uq_branches_org_primary.
  clearOtherPrimaryBranches: `
    UPDATE branches
    SET is_primary_branch = FALSE, updated_at = CURRENT_TIMESTAMP
    WHERE organization_id = $1
      AND is_primary_branch = TRUE
      AND ($2::bigint IS NULL OR id <> $2::bigint)
  `,
  // Authorization + business-rule check for branch creation/edit: is this organization one the
  // user actually has an active membership in, and what is its current status?
  findAccessibleOrganizationForUser: `
    SELECT o.id, o.organization_code, o.organization_name, o.organization_status
    FROM organizations o
    JOIN user_organization_memberships uom ON uom.organization_id = o.id
    WHERE o.id = $1
      AND uom.user_id = $2
      AND uom.membership_status = 'active'
  `,
} as const;
