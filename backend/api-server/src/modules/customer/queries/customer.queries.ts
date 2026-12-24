// Dynamic ORDER BY is built from CUSTOMER_LIST_SORTABLE_COLUMNS (a fixed, code-defined allowlist
// in customer.model.ts) - never from raw user input - per AGENTS.md's SQL safety rule. Every
// filter value itself is still a bound parameter.

// Every customer always has exactly one primary address (enforced by customer.service.ts), so
// that join is an INNER JOIN. A customer's contacts array can be empty, so the primary contact is
// a LEFT JOIN - contact_person/mobile_number in the result are nullable.
const CUSTOMER_LIST_SELECT = `
  SELECT
    cu.id, cu.customer_code, cu.customer_name, cu.display_name,
    o.id AS organization_id, o.organization_name, o.organization_code,
    cu.branch_id, b.branch_name,
    ct.master_name AS customer_type_name,
    c.name AS country_name,
    state.master_name AS state_name,
    addr.district, addr.city, contact.contact_person, contact.mobile_number,
    cu.customer_status, cu.created_at
  FROM customers cu
  JOIN organizations o ON o.id = cu.organization_id
  LEFT JOIN branches b ON b.id = cu.branch_id
  JOIN common_masters ct ON ct.id = cu.customer_type_id
  JOIN addresses addr ON addr.customer_id = cu.id AND addr.is_primary = true
  JOIN countries c ON c.iso2 = addr.country_code
  JOIN common_masters state ON state.id = addr.state_id
  LEFT JOIN contacts contact ON contact.customer_id = cu.id AND contact.is_primary = true
  JOIN user_organization_memberships uom ON uom.organization_id = cu.organization_id
  WHERE uom.user_id = $1
    AND uom.membership_status = 'active'
    AND ($2::text IS NULL OR
      cu.customer_code ILIKE $2 OR cu.customer_name ILIKE $2 OR cu.display_name ILIKE $2 OR
      o.organization_name ILIKE $2 OR o.organization_code ILIKE $2 OR
      addr.city ILIKE $2 OR addr.district ILIKE $2)
    AND ($3::bigint IS NULL OR cu.organization_id = $3::bigint)
    AND ($4::bigint IS NULL OR cu.branch_id = $4::bigint)
    AND ($5::bigint IS NULL OR cu.customer_type_id = $5::bigint)
    AND ($6::varchar IS NULL OR addr.country_code = $6::varchar)
    AND ($7::bigint IS NULL OR addr.state_id = $7::bigint)
    AND ($8::varchar IS NULL OR
      ($8::varchar = 'organization' AND cu.branch_id IS NULL) OR
      ($8::varchar = 'branch' AND cu.branch_id IS NOT NULL))
    AND ($9::varchar IS NULL OR cu.customer_status = $9::varchar)
    AND ($10::date IS NULL OR cu.created_at::date >= $10::date)
    AND ($11::date IS NULL OR cu.created_at::date <= $11::date)
`;

export const CustomerQueries = {
  // orderByColumn/direction come only from the fixed allowlist, interpolated directly (not bound -
  // there is no $N for them); $12/$13 are the bound LIMIT/OFFSET values.
  list: (orderByColumn: string, direction: 'ASC' | 'DESC') => `
    ${CUSTOMER_LIST_SELECT}
    ORDER BY ${orderByColumn} ${direction}, cu.id ASC
    LIMIT $12 OFFSET $13
  `,
  count: `
    SELECT COUNT(*)::int AS total
    FROM customers cu
    JOIN organizations o ON o.id = cu.organization_id
    LEFT JOIN branches b ON b.id = cu.branch_id
    JOIN common_masters ct ON ct.id = cu.customer_type_id
    JOIN addresses addr ON addr.customer_id = cu.id AND addr.is_primary = true
    JOIN countries c ON c.iso2 = addr.country_code
    JOIN common_masters state ON state.id = addr.state_id
    LEFT JOIN contacts contact ON contact.customer_id = cu.id AND contact.is_primary = true
    JOIN user_organization_memberships uom ON uom.organization_id = cu.organization_id
    WHERE uom.user_id = $1
      AND uom.membership_status = 'active'
      AND ($2::text IS NULL OR
        cu.customer_code ILIKE $2 OR cu.customer_name ILIKE $2 OR cu.display_name ILIKE $2 OR
        o.organization_name ILIKE $2 OR o.organization_code ILIKE $2 OR
        addr.city ILIKE $2 OR addr.district ILIKE $2)
      AND ($3::bigint IS NULL OR cu.organization_id = $3::bigint)
      AND ($4::bigint IS NULL OR cu.branch_id = $4::bigint)
      AND ($5::bigint IS NULL OR cu.customer_type_id = $5::bigint)
      AND ($6::varchar IS NULL OR addr.country_code = $6::varchar)
      AND ($7::bigint IS NULL OR addr.state_id = $7::bigint)
      AND ($8::varchar IS NULL OR
        ($8::varchar = 'organization' AND cu.branch_id IS NULL) OR
        ($8::varchar = 'branch' AND cu.branch_id IS NOT NULL))
      AND ($9::varchar IS NULL OR cu.customer_status = $9::varchar)
      AND ($10::date IS NULL OR cu.created_at::date >= $10::date)
      AND ($11::date IS NULL OR cu.created_at::date <= $11::date)
  `,
  summaryCounts: `
    SELECT
      COUNT(*)::int AS total,
      COUNT(*) FILTER (WHERE cu.customer_status = 'active')::int AS active,
      COUNT(*) FILTER (WHERE cu.customer_status = 'inactive')::int AS inactive
    FROM customers cu
    JOIN user_organization_memberships uom ON uom.organization_id = cu.organization_id
    WHERE uom.user_id = $1
      AND uom.membership_status = 'active'
  `,
  create: `
    INSERT INTO customers (
      organization_id, branch_id, customer_type_id, entity_nature_id, customer_name, customer_code, display_name,
      business_description, website, payment_terms_id, credit_period_days, credit_limit, currency_code,
      remarks, created_by, updated_by
    )
    VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $15)
    RETURNING id, organization_id, tenant_id, branch_id, customer_type_id, entity_nature_id, customer_name, customer_code,
      display_name, business_description, website, payment_terms_id, credit_period_days, credit_limit, currency_code,
      customer_status, remarks, created_by, updated_by, created_at, updated_at
  `,
  update: `
    UPDATE customers
    SET branch_id = $2, customer_type_id = $3, entity_nature_id = $4, customer_name = $5, customer_code = $6,
      display_name = $7, business_description = $8, website = $9, payment_terms_id = $10,
      credit_period_days = $11, credit_limit = $12, currency_code = $13, customer_status = $14,
      remarks = $15, updated_by = $16, updated_at = CURRENT_TIMESTAMP
    WHERE id = $1
    RETURNING id, organization_id, tenant_id, branch_id, customer_type_id, entity_nature_id, customer_name, customer_code,
      display_name, business_description, website, payment_terms_id, credit_period_days, credit_limit, currency_code,
      customer_status, remarks, created_by, updated_by, created_at, updated_at
  `,
  updateStatus: `
    UPDATE customers
    SET customer_status = $2, updated_by = $3, updated_at = CURRENT_TIMESTAMP
    WHERE id = $1
    RETURNING id, organization_id, tenant_id, branch_id, customer_type_id, entity_nature_id, customer_name, customer_code,
      display_name, business_description, website, payment_terms_id, credit_period_days, credit_limit, currency_code,
      customer_status, remarks, created_by, updated_by, created_at, updated_at
  `,
  findListItemById: `
    SELECT
      cu.id, cu.customer_code, cu.customer_name, cu.display_name,
      o.id AS organization_id, o.organization_name, o.organization_code,
      cu.branch_id, b.branch_name,
      ct.master_name AS customer_type_name,
      c.name AS country_name,
      state.master_name AS state_name,
      addr.district, addr.city, contact.contact_person, contact.mobile_number,
      cu.customer_status, cu.created_at
    FROM customers cu
    JOIN organizations o ON o.id = cu.organization_id
    LEFT JOIN branches b ON b.id = cu.branch_id
    JOIN common_masters ct ON ct.id = cu.customer_type_id
    JOIN addresses addr ON addr.customer_id = cu.id AND addr.is_primary = true
    JOIN countries c ON c.iso2 = addr.country_code
    JOIN common_masters state ON state.id = addr.state_id
    LEFT JOIN contacts contact ON contact.customer_id = cu.id AND contact.is_primary = true
    WHERE cu.id = $1
  `,
  findById: `
    SELECT id, organization_id, tenant_id, branch_id, customer_type_id, entity_nature_id, customer_name, customer_code,
      display_name, business_description, website, payment_terms_id, credit_period_days, credit_limit, currency_code,
      customer_status, remarks, created_by, updated_by, created_at, updated_at
    FROM customers
    WHERE id = $1
  `,
  // Authorization check: is the customer's owning organization one the user has an active
  // membership in? Used before any read/write on a specific customer id.
  findByIdForUser: `
    SELECT cu.id, cu.organization_id, cu.tenant_id, cu.branch_id, cu.customer_type_id, cu.entity_nature_id, cu.customer_name, cu.customer_code,
      cu.display_name, cu.business_description, cu.website, cu.payment_terms_id, cu.credit_period_days, cu.credit_limit, cu.currency_code,
      cu.customer_status, cu.remarks, cu.created_by, cu.updated_by, cu.created_at, cu.updated_at
    FROM customers cu
    JOIN user_organization_memberships uom ON uom.organization_id = cu.organization_id
    WHERE cu.id = $1
      AND uom.user_id = $2
      AND uom.membership_status = 'active'
  `,
  // Authorization + business-rule check for customer creation/edit: is this organization one the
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
  // belong to the same organization as the customer.
  findBranchById: `
    SELECT id, organization_id, branch_name, branch_status
    FROM branches
    WHERE id = $1
  `,
} as const;
