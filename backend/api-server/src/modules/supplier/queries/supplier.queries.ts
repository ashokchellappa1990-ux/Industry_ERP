// Dynamic ORDER BY is built from SUPPLIER_LIST_SORTABLE_COLUMNS (a fixed, code-defined allowlist
// in supplier.model.ts) - never from raw user input - per AGENTS.md's SQL safety rule. Every
// filter value itself is still a bound parameter.

// Every supplier always has exactly one primary address (enforced by supplier.service.ts), so
// that join is an INNER JOIN. A supplier's contacts array can be empty, so the primary contact is
// a LEFT JOIN - contact_person/mobile_number in the result are nullable exactly like the old
// inline columns were.
const SUPPLIER_LIST_SELECT = `
  SELECT
    s.id, s.supplier_code, s.supplier_name, s.display_name,
    o.id AS organization_id, o.organization_name, o.organization_code,
    s.branch_id, b.branch_name,
    st.master_name AS supplier_type_name,
    c.name AS country_name,
    state.master_name AS state_name,
    addr.district, addr.city, contact.contact_person, contact.mobile_number,
    s.supplier_status, s.created_at
  FROM suppliers s
  JOIN organizations o ON o.id = s.organization_id
  LEFT JOIN branches b ON b.id = s.branch_id
  JOIN common_masters st ON st.id = s.supplier_type_id
  JOIN addresses addr ON addr.supplier_id = s.id AND addr.is_primary = true
  JOIN countries c ON c.iso2 = addr.country_code
  JOIN common_masters state ON state.id = addr.state_id
  LEFT JOIN contacts contact ON contact.supplier_id = s.id AND contact.is_primary = true
  JOIN user_organization_memberships uom ON uom.organization_id = s.organization_id
  WHERE uom.user_id = $1
    AND uom.membership_status = 'active'
    AND ($2::text IS NULL OR
      s.supplier_code ILIKE $2 OR s.supplier_name ILIKE $2 OR s.display_name ILIKE $2 OR
      o.organization_name ILIKE $2 OR o.organization_code ILIKE $2 OR
      addr.city ILIKE $2 OR addr.district ILIKE $2)
    AND ($3::bigint IS NULL OR s.organization_id = $3::bigint)
    AND ($4::bigint IS NULL OR s.branch_id = $4::bigint)
    AND ($5::bigint IS NULL OR s.supplier_type_id = $5::bigint)
    AND ($6::varchar IS NULL OR addr.country_code = $6::varchar)
    AND ($7::bigint IS NULL OR addr.state_id = $7::bigint)
    AND ($8::varchar IS NULL OR
      ($8::varchar = 'organization' AND s.branch_id IS NULL) OR
      ($8::varchar = 'branch' AND s.branch_id IS NOT NULL))
    AND ($9::varchar IS NULL OR s.supplier_status = $9::varchar)
    AND ($10::date IS NULL OR s.created_at::date >= $10::date)
    AND ($11::date IS NULL OR s.created_at::date <= $11::date)
    AND ($12::boolean IS NOT TRUE OR NOT EXISTS (SELECT 1 FROM transport_companies tc WHERE tc.supplier_id = s.id))
`;

export const SupplierQueries = {
  // $12 excludes the auto-created linked supplier every Transport Company owns (migration 048) -
  // not a real material supplier. orderByColumn comes from the fixed SUPPLIER_LIST_SORTABLE_COLUMNS
  // allowlist (never raw user input), so it's interpolated directly rather than bound. $13/$14 =
  // LIMIT/OFFSET supplied positionally.
  list: (orderByColumn: string, direction: 'ASC' | 'DESC') => `
    ${SUPPLIER_LIST_SELECT}
    ORDER BY ${orderByColumn} ${direction}, s.id ASC
    LIMIT $13 OFFSET $14
  `,
  count: `
    SELECT COUNT(*)::int AS total
    FROM suppliers s
    JOIN organizations o ON o.id = s.organization_id
    LEFT JOIN branches b ON b.id = s.branch_id
    JOIN common_masters st ON st.id = s.supplier_type_id
    JOIN addresses addr ON addr.supplier_id = s.id AND addr.is_primary = true
    JOIN countries c ON c.iso2 = addr.country_code
    JOIN common_masters state ON state.id = addr.state_id
    LEFT JOIN contacts contact ON contact.supplier_id = s.id AND contact.is_primary = true
    JOIN user_organization_memberships uom ON uom.organization_id = s.organization_id
    WHERE uom.user_id = $1
      AND uom.membership_status = 'active'
      AND ($2::text IS NULL OR
        s.supplier_code ILIKE $2 OR s.supplier_name ILIKE $2 OR s.display_name ILIKE $2 OR
        o.organization_name ILIKE $2 OR o.organization_code ILIKE $2 OR
        addr.city ILIKE $2 OR addr.district ILIKE $2)
      AND ($3::bigint IS NULL OR s.organization_id = $3::bigint)
      AND ($4::bigint IS NULL OR s.branch_id = $4::bigint)
      AND ($5::bigint IS NULL OR s.supplier_type_id = $5::bigint)
      AND ($6::varchar IS NULL OR addr.country_code = $6::varchar)
      AND ($7::bigint IS NULL OR addr.state_id = $7::bigint)
      AND ($8::varchar IS NULL OR
        ($8::varchar = 'organization' AND s.branch_id IS NULL) OR
        ($8::varchar = 'branch' AND s.branch_id IS NOT NULL))
      AND ($9::varchar IS NULL OR s.supplier_status = $9::varchar)
      AND ($10::date IS NULL OR s.created_at::date >= $10::date)
      AND ($11::date IS NULL OR s.created_at::date <= $11::date)
      AND ($12::boolean IS NOT TRUE OR NOT EXISTS (SELECT 1 FROM transport_companies tc WHERE tc.supplier_id = s.id))
  `,
  summaryCounts: `
    SELECT
      COUNT(*)::int AS total,
      COUNT(*) FILTER (WHERE s.supplier_status = 'active')::int AS active,
      COUNT(*) FILTER (WHERE s.supplier_status = 'inactive')::int AS inactive
    FROM suppliers s
    JOIN user_organization_memberships uom ON uom.organization_id = s.organization_id
    WHERE uom.user_id = $1
      AND uom.membership_status = 'active'
  `,
  create: `
    INSERT INTO suppliers (
      organization_id, branch_id, supplier_type_id, entity_nature_id, supplier_name, supplier_code, display_name,
      business_description, website, payment_terms_id, credit_period_days, currency_code,
      remarks, created_by, updated_by
    )
    VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $14)
    RETURNING id, organization_id, tenant_id, branch_id, supplier_type_id, entity_nature_id, supplier_name, supplier_code,
      display_name, business_description, website, payment_terms_id, credit_period_days, currency_code,
      supplier_status, remarks, created_by, updated_by, created_at, updated_at
  `,
  update: `
    UPDATE suppliers
    SET branch_id = $2, supplier_type_id = $3, entity_nature_id = $4, supplier_name = $5, supplier_code = $6,
      display_name = $7, business_description = $8, website = $9, payment_terms_id = $10,
      credit_period_days = $11, currency_code = $12, supplier_status = $13,
      remarks = $14, updated_by = $15, updated_at = CURRENT_TIMESTAMP
    WHERE id = $1
    RETURNING id, organization_id, tenant_id, branch_id, supplier_type_id, entity_nature_id, supplier_name, supplier_code,
      display_name, business_description, website, payment_terms_id, credit_period_days, currency_code,
      supplier_status, remarks, created_by, updated_by, created_at, updated_at
  `,
  updateStatus: `
    UPDATE suppliers
    SET supplier_status = $2, updated_by = $3, updated_at = CURRENT_TIMESTAMP
    WHERE id = $1
    RETURNING id, organization_id, tenant_id, branch_id, supplier_type_id, entity_nature_id, supplier_name, supplier_code,
      display_name, business_description, website, payment_terms_id, credit_period_days, currency_code,
      supplier_status, remarks, created_by, updated_by, created_at, updated_at
  `,
  findListItemById: `
    SELECT
      s.id, s.supplier_code, s.supplier_name, s.display_name,
      o.id AS organization_id, o.organization_name, o.organization_code,
      s.branch_id, b.branch_name,
      st.master_name AS supplier_type_name,
      c.name AS country_name,
      state.master_name AS state_name,
      addr.district, addr.city, contact.contact_person, contact.mobile_number,
      s.supplier_status, s.created_at
    FROM suppliers s
    JOIN organizations o ON o.id = s.organization_id
    LEFT JOIN branches b ON b.id = s.branch_id
    JOIN common_masters st ON st.id = s.supplier_type_id
    JOIN addresses addr ON addr.supplier_id = s.id AND addr.is_primary = true
    JOIN countries c ON c.iso2 = addr.country_code
    JOIN common_masters state ON state.id = addr.state_id
    LEFT JOIN contacts contact ON contact.supplier_id = s.id AND contact.is_primary = true
    WHERE s.id = $1
  `,
  findById: `
    SELECT id, organization_id, tenant_id, branch_id, supplier_type_id, entity_nature_id, supplier_name, supplier_code,
      display_name, business_description, website, payment_terms_id, credit_period_days, currency_code,
      supplier_status, remarks, created_by, updated_by, created_at, updated_at
    FROM suppliers
    WHERE id = $1
  `,
  // Authorization check: is the supplier's owning organization one the user has an active
  // membership in? Used before any read/write on a specific supplier id.
  findByIdForUser: `
    SELECT s.id, s.organization_id, s.tenant_id, s.branch_id, s.supplier_type_id, s.entity_nature_id, s.supplier_name, s.supplier_code,
      s.display_name, s.business_description, s.website, s.payment_terms_id, s.credit_period_days, s.currency_code,
      s.supplier_status, s.remarks, s.created_by, s.updated_by, s.created_at, s.updated_at
    FROM suppliers s
    JOIN user_organization_memberships uom ON uom.organization_id = s.organization_id
    WHERE s.id = $1
      AND uom.user_id = $2
      AND uom.membership_status = 'active'
  `,
  // Authorization + business-rule check for supplier creation/edit: is this organization one the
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
  // belong to the same organization as the supplier.
  findBranchById: `
    SELECT id, organization_id, branch_name, branch_status
    FROM branches
    WHERE id = $1
  `,
} as const;
