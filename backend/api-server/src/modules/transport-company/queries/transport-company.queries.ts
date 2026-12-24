// Dynamic ORDER BY is built from TRANSPORT_COMPANY_LIST_SORTABLE_COLUMNS (a fixed, code-defined
// allowlist in transport-company.model.ts) - never from raw user input - per AGENTS.md's SQL
// safety rule. Every filter value itself is still a bound parameter.
//
// contact/gstin below are resolved via a join against the linked supplier's primary contact and
// GST tax registration - the exact template Supplier's own list query already uses (see
// supplier.queries.ts's SUPPLIER_LIST_SELECT), joined here by tc.supplier_id instead of s.id.

const TRANSPORT_COMPANY_LIST_JOIN = `
  FROM transport_companies tc
  JOIN organizations o ON o.id = tc.organization_id
  LEFT JOIN branches b ON b.id = tc.branch_id
  LEFT JOIN contacts contact ON contact.supplier_id = tc.supplier_id AND contact.is_primary = true
  LEFT JOIN tax_registrations gst ON gst.supplier_id = tc.supplier_id
    AND gst.tax_type_id = (SELECT id FROM common_masters WHERE master_type = 'TAX_TYPE' AND master_code = 'IN-GST')
  JOIN user_organization_memberships uom_access ON uom_access.organization_id = tc.organization_id
`;

const TRANSPORT_COMPANY_LIST_WHERE = `
  WHERE uom_access.user_id = $1
    AND uom_access.membership_status = 'active'
    AND ($2::text IS NULL OR
      tc.transport_company_code ILIKE $2 OR tc.transport_company_name ILIKE $2 OR contact.mobile_number ILIKE $2 OR
      o.organization_name ILIKE $2 OR o.organization_code ILIKE $2)
    AND ($3::bigint IS NULL OR tc.organization_id = $3::bigint)
    AND ($4::bigint IS NULL OR tc.branch_id = $4::bigint)
    AND ($5::varchar IS NULL OR tc.transport_company_status = $5::varchar)
    AND ($6::date IS NULL OR tc.created_at::date >= $6::date)
    AND ($7::date IS NULL OR tc.created_at::date <= $7::date)
`;

const TRANSPORT_COMPANY_LIST_SELECT = `
  SELECT
    tc.id, tc.transport_company_code, tc.transport_company_name,
    o.id AS organization_id, o.organization_name, o.organization_code,
    tc.branch_id, b.branch_name,
    contact.contact_person, contact.mobile_number AS phone, gst.registration_number AS gstin,
    tc.transport_company_status, tc.created_at
  ${TRANSPORT_COMPANY_LIST_JOIN}
  ${TRANSPORT_COMPANY_LIST_WHERE}
`;

const TRANSPORT_COMPANY_LIST_COUNT = `
  SELECT COUNT(*)::int AS total
  ${TRANSPORT_COMPANY_LIST_JOIN}
  ${TRANSPORT_COMPANY_LIST_WHERE}
`;

const TRANSPORT_COMPANY_COLUMNS = `
  id, organization_id, tenant_id, branch_id, transport_company_code, transport_company_name,
  supplier_id, transport_company_status, remarks, created_by, updated_by, created_at, updated_at
`;

export const TransportCompanyQueries = {
  // orderByColumn/direction come only from the fixed allowlist, interpolated directly (not bound -
  // there is no $N for them); $8/$9 are the bound LIMIT/OFFSET values.
  list: (orderByColumn: string, direction: 'ASC' | 'DESC') => `
    ${TRANSPORT_COMPANY_LIST_SELECT}
    ORDER BY ${orderByColumn} ${direction}, tc.id ASC
    LIMIT $8 OFFSET $9
  `,
  count: TRANSPORT_COMPANY_LIST_COUNT,
  summaryCounts: `
    SELECT
      COUNT(*)::int AS total,
      COUNT(*) FILTER (WHERE tc.transport_company_status = 'active')::int AS active,
      COUNT(*) FILTER (WHERE tc.transport_company_status = 'inactive')::int AS inactive
    FROM transport_companies tc
    JOIN user_organization_memberships uom ON uom.organization_id = tc.organization_id
    WHERE uom.user_id = $1
      AND uom.membership_status = 'active'
  `,
  create: `
    INSERT INTO transport_companies (
      organization_id, branch_id, transport_company_code, transport_company_name, supplier_id,
      remarks, created_by, updated_by
    )
    VALUES (
      $1, $2, $3, $4, $5, $6, $7, $7
    )
    RETURNING ${TRANSPORT_COMPANY_COLUMNS}
  `,
  // supplier_id is immutable after creation - the linked supplier row is updated separately
  // (through the Supplier module's own service), never re-pointed here.
  update: `
    UPDATE transport_companies
    SET branch_id = $2, transport_company_code = $3, transport_company_name = $4,
      transport_company_status = $5, remarks = $6, updated_by = $7, updated_at = CURRENT_TIMESTAMP
    WHERE id = $1
    RETURNING ${TRANSPORT_COMPANY_COLUMNS}
  `,
  updateStatus: `
    UPDATE transport_companies
    SET transport_company_status = $2, updated_by = $3, updated_at = CURRENT_TIMESTAMP
    WHERE id = $1
    RETURNING ${TRANSPORT_COMPANY_COLUMNS}
  `,
  findListItemById: `
    SELECT
      tc.id, tc.transport_company_code, tc.transport_company_name,
      o.id AS organization_id, o.organization_name, o.organization_code,
      tc.branch_id, b.branch_name,
      contact.contact_person, contact.mobile_number AS phone, gst.registration_number AS gstin,
      tc.transport_company_status, tc.created_at
    FROM transport_companies tc
    JOIN organizations o ON o.id = tc.organization_id
    LEFT JOIN branches b ON b.id = tc.branch_id
    LEFT JOIN contacts contact ON contact.supplier_id = tc.supplier_id AND contact.is_primary = true
    LEFT JOIN tax_registrations gst ON gst.supplier_id = tc.supplier_id
      AND gst.tax_type_id = (SELECT id FROM common_masters WHERE master_type = 'TAX_TYPE' AND master_code = 'IN-GST')
    WHERE tc.id = $1
  `,
  findById: `
    SELECT ${TRANSPORT_COMPANY_COLUMNS}
    FROM transport_companies
    WHERE id = $1
  `,
  // Authorization check: is the transport company's owning organization one the user has an active
  // membership in? Used before any read/write on a specific transport company id.
  findByIdForUser: `
    SELECT tc.id, tc.organization_id, tc.tenant_id, tc.branch_id, tc.transport_company_code, tc.transport_company_name,
      tc.supplier_id, tc.transport_company_status, tc.remarks, tc.created_by, tc.updated_by,
      tc.created_at, tc.updated_at
    FROM transport_companies tc
    JOIN user_organization_memberships uom ON uom.organization_id = tc.organization_id
    WHERE tc.id = $1
      AND uom.user_id = $2
      AND uom.membership_status = 'active'
  `,
  // Authorization + business-rule check for transport company creation/edit: is this organization
  // one the user actually has an active membership in, and what is its current status?
  findAccessibleOrganizationForUser: `
    SELECT o.id, o.organization_code, o.organization_name, o.organization_status
    FROM organizations o
    JOIN user_organization_memberships uom ON uom.organization_id = o.id
    WHERE o.id = $1
      AND uom.user_id = $2
      AND uom.membership_status = 'active'
  `,
  // Branch scope check for the "Associated With: Specific Branch" case: the chosen branch must
  // belong to the same organization as the transport company.
  findBranchById: `
    SELECT id, organization_id, branch_name, branch_status
    FROM branches
    WHERE id = $1
  `,
} as const;
