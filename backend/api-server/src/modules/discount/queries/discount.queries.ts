// Dynamic ORDER BY is built from DISCOUNT_LIST_SORTABLE_COLUMNS (a fixed, code-defined allowlist in
// discount.model.ts) - never from raw user input - per AGENTS.md's SQL safety rule. Every filter
// value itself is still a bound parameter.

const DISCOUNT_LIST_SELECT = `
  SELECT
    d.id, d.discount_code, d.discount_name,
    o.id AS organization_id, o.organization_name, o.organization_code,
    d.branch_id, b.branch_name,
    d.discount_scope,
    d.customer_id, c.customer_name,
    d.item_id, i.item_name,
    d.discount_value_type, d.discount_value, d.currency_code,
    d.effective_from, d.effective_to, d.discount_status, d.created_at
  FROM discounts d
  JOIN organizations o ON o.id = d.organization_id
  LEFT JOIN branches b ON b.id = d.branch_id
  LEFT JOIN customers c ON c.id = d.customer_id
  LEFT JOIN items i ON i.id = d.item_id
  JOIN user_organization_memberships uom_access ON uom_access.organization_id = d.organization_id
  WHERE uom_access.user_id = $1
    AND uom_access.membership_status = 'active'
    AND ($2::text IS NULL OR
      d.discount_code ILIKE $2 OR d.discount_name ILIKE $2 OR
      o.organization_name ILIKE $2 OR o.organization_code ILIKE $2)
    AND ($3::bigint IS NULL OR d.organization_id = $3::bigint)
    AND ($4::bigint IS NULL OR d.branch_id = $4::bigint)
    AND ($5::varchar IS NULL OR d.discount_scope = $5::varchar)
    AND ($6::bigint IS NULL OR d.customer_id = $6::bigint)
    AND ($7::bigint IS NULL OR d.item_id = $7::bigint)
    AND ($8::varchar IS NULL OR d.discount_status = $8::varchar)
    AND ($9::date IS NULL OR d.created_at::date >= $9::date)
    AND ($10::date IS NULL OR d.created_at::date <= $10::date)
`;

const DISCOUNT_LIST_COUNT = `
  SELECT COUNT(*)::int AS total
  FROM discounts d
  JOIN organizations o ON o.id = d.organization_id
  LEFT JOIN branches b ON b.id = d.branch_id
  LEFT JOIN customers c ON c.id = d.customer_id
  LEFT JOIN items i ON i.id = d.item_id
  JOIN user_organization_memberships uom_access ON uom_access.organization_id = d.organization_id
  WHERE uom_access.user_id = $1
    AND uom_access.membership_status = 'active'
    AND ($2::text IS NULL OR
      d.discount_code ILIKE $2 OR d.discount_name ILIKE $2 OR
      o.organization_name ILIKE $2 OR o.organization_code ILIKE $2)
    AND ($3::bigint IS NULL OR d.organization_id = $3::bigint)
    AND ($4::bigint IS NULL OR d.branch_id = $4::bigint)
    AND ($5::varchar IS NULL OR d.discount_scope = $5::varchar)
    AND ($6::bigint IS NULL OR d.customer_id = $6::bigint)
    AND ($7::bigint IS NULL OR d.item_id = $7::bigint)
    AND ($8::varchar IS NULL OR d.discount_status = $8::varchar)
    AND ($9::date IS NULL OR d.created_at::date >= $9::date)
    AND ($10::date IS NULL OR d.created_at::date <= $10::date)
`;

const DISCOUNT_COLUMNS = `
  id, organization_id, tenant_id, branch_id, discount_scope, customer_id, item_id, discount_code,
  discount_name, description, discount_value_type, discount_value, currency_code, effective_from,
  effective_to, discount_status, remarks, created_by, updated_by, created_at, updated_at
`;

export const DiscountQueries = {
  // orderByColumn/direction come only from the fixed allowlist, interpolated directly (not bound -
  // there is no $N for them); $11/$12 are the bound LIMIT/OFFSET values.
  list: (orderByColumn: string, direction: 'ASC' | 'DESC') => `
    ${DISCOUNT_LIST_SELECT}
    ORDER BY ${orderByColumn} ${direction}, d.id ASC
    LIMIT $11 OFFSET $12
  `,
  count: DISCOUNT_LIST_COUNT,
  summaryCounts: `
    SELECT
      COUNT(*)::int AS total,
      COUNT(*) FILTER (WHERE d.discount_status = 'active')::int AS active,
      COUNT(*) FILTER (WHERE d.discount_status = 'inactive')::int AS inactive
    FROM discounts d
    JOIN user_organization_memberships uom ON uom.organization_id = d.organization_id
    WHERE uom.user_id = $1
      AND uom.membership_status = 'active'
  `,
  create: `
    INSERT INTO discounts (
      organization_id, branch_id, discount_scope, customer_id, item_id, discount_code, discount_name,
      description, discount_value_type, discount_value, currency_code, effective_from, effective_to,
      remarks, created_by, updated_by
    )
    VALUES (
      $1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $15
    )
    RETURNING ${DISCOUNT_COLUMNS}
  `,
  update: `
    UPDATE discounts
    SET branch_id = $2, discount_scope = $3, customer_id = $4, item_id = $5, discount_code = $6,
      discount_name = $7, description = $8, discount_value_type = $9, discount_value = $10,
      currency_code = $11, effective_from = $12, effective_to = $13, discount_status = $14,
      remarks = $15, updated_by = $16, updated_at = CURRENT_TIMESTAMP
    WHERE id = $1
    RETURNING ${DISCOUNT_COLUMNS}
  `,
  updateStatus: `
    UPDATE discounts
    SET discount_status = $2, updated_by = $3, updated_at = CURRENT_TIMESTAMP
    WHERE id = $1
    RETURNING ${DISCOUNT_COLUMNS}
  `,
  findListItemById: `
    SELECT
      d.id, d.discount_code, d.discount_name,
      o.id AS organization_id, o.organization_name, o.organization_code,
      d.branch_id, b.branch_name,
      d.discount_scope,
      d.customer_id, c.customer_name,
      d.item_id, i.item_name,
      d.discount_value_type, d.discount_value, d.currency_code,
      d.effective_from, d.effective_to, d.discount_status, d.created_at
    FROM discounts d
    JOIN organizations o ON o.id = d.organization_id
    LEFT JOIN branches b ON b.id = d.branch_id
    LEFT JOIN customers c ON c.id = d.customer_id
    LEFT JOIN items i ON i.id = d.item_id
    WHERE d.id = $1
  `,
  findById: `
    SELECT ${DISCOUNT_COLUMNS}
    FROM discounts
    WHERE id = $1
  `,
  // Authorization check: is the discount's owning organization one the user has an active
  // membership in? Used before any read/write on a specific discount id.
  findByIdForUser: `
    SELECT d.id, d.organization_id, d.tenant_id, d.branch_id, d.discount_scope, d.customer_id, d.item_id,
      d.discount_code, d.discount_name, d.description, d.discount_value_type, d.discount_value,
      d.currency_code, d.effective_from, d.effective_to, d.discount_status, d.remarks, d.created_by,
      d.updated_by, d.created_at, d.updated_at
    FROM discounts d
    JOIN user_organization_memberships uom ON uom.organization_id = d.organization_id
    WHERE d.id = $1
      AND uom.user_id = $2
      AND uom.membership_status = 'active'
  `,
  // Authorization + business-rule check for discount creation/edit: is this organization one the
  // user actually has an active membership in, and what is its current status?
  findAccessibleOrganizationForUser: `
    SELECT o.id, o.organization_code, o.organization_name, o.organization_status
    FROM organizations o
    JOIN user_organization_memberships uom ON uom.organization_id = o.id
    WHERE o.id = $1
      AND uom.user_id = $2
      AND uom.membership_status = 'active'
  `,
  // Branch scope check for the "Associated With: Specific Branch" case: the chosen branch must
  // belong to the same organization as the discount.
  findBranchById: `
    SELECT id, organization_id, branch_name, branch_status
    FROM branches
    WHERE id = $1
  `,
  // Read-only existence/ownership checks against the Customer and Item modules' own tables -
  // mirrors how item.queries.ts reads organizations/branches directly rather than going through
  // another module's repository class (AGENTS.md rule #5 is about cross-module writes, not reads).
  findCustomerById: `
    SELECT id, organization_id, customer_name, customer_status
    FROM customers
    WHERE id = $1
  `,
  findItemById: `
    SELECT id, organization_id, item_name, item_status
    FROM items
    WHERE id = $1
  `,
} as const;
