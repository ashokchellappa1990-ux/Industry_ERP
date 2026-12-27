// Dynamic ORDER BY is built from SUPPLIER_PP_CONFIG_LIST_SORTABLE_COLUMNS (a fixed, code-defined
// allowlist in supplier-pp-config.model.ts) - never from raw user input - per AGENTS.md's SQL
// safety rule. Every filter value itself is still a bound parameter.

const SUPPLIER_PP_CONFIG_LIST_SELECT = `
  SELECT
    spc.id,
    o.id AS organization_id, o.organization_name, o.organization_code,
    spc.supplier_id, s.supplier_name,
    spc.item_id, i.item_name,
    spc.pp_rate, spc.effective_from, spc.config_status, spc.created_at
  FROM supplier_pp_configs spc
  JOIN organizations o ON o.id = spc.organization_id
  JOIN suppliers s ON s.id = spc.supplier_id
  JOIN items i ON i.id = spc.item_id
  JOIN user_organization_memberships uom_access ON uom_access.organization_id = spc.organization_id
  WHERE uom_access.user_id = $1
    AND uom_access.membership_status = 'active'
    AND ($2::bigint IS NULL OR spc.organization_id = $2::bigint)
    AND ($3::bigint IS NULL OR spc.supplier_id = $3::bigint)
    AND ($4::bigint IS NULL OR spc.item_id = $4::bigint)
    AND ($5::varchar IS NULL OR spc.config_status = $5::varchar)
`;

const SUPPLIER_PP_CONFIG_LIST_COUNT = `
  SELECT COUNT(*)::int AS total
  FROM supplier_pp_configs spc
  JOIN organizations o ON o.id = spc.organization_id
  JOIN suppliers s ON s.id = spc.supplier_id
  JOIN items i ON i.id = spc.item_id
  JOIN user_organization_memberships uom_access ON uom_access.organization_id = spc.organization_id
  WHERE uom_access.user_id = $1
    AND uom_access.membership_status = 'active'
    AND ($2::bigint IS NULL OR spc.organization_id = $2::bigint)
    AND ($3::bigint IS NULL OR spc.supplier_id = $3::bigint)
    AND ($4::bigint IS NULL OR spc.item_id = $4::bigint)
    AND ($5::varchar IS NULL OR spc.config_status = $5::varchar)
`;

const SUPPLIER_PP_CONFIG_COLUMNS = `
  id, organization_id, tenant_id, branch_id, supplier_id, item_id, pp_rate, effective_from,
  config_status, created_by, updated_by, created_at, updated_at
`;

export const SupplierPpConfigQueries = {
  // orderByColumn/direction come only from the fixed allowlist, interpolated directly (not bound -
  // there is no $N for them); $6/$7 are the bound LIMIT/OFFSET values.
  list: (orderByColumn: string, direction: 'ASC' | 'DESC') => `
    ${SUPPLIER_PP_CONFIG_LIST_SELECT}
    ORDER BY ${orderByColumn} ${direction}, spc.id ASC
    LIMIT $6 OFFSET $7
  `,
  count: SUPPLIER_PP_CONFIG_LIST_COUNT,
  create: `
    INSERT INTO supplier_pp_configs (
      organization_id, supplier_id, item_id, pp_rate, effective_from, created_by, updated_by
    )
    VALUES ($1, $2, $3, $4, $5, $6, $6)
    RETURNING ${SUPPLIER_PP_CONFIG_COLUMNS}
  `,
  update: `
    UPDATE supplier_pp_configs
    SET supplier_id = $2, item_id = $3, pp_rate = $4, effective_from = $5, config_status = $6,
      updated_by = $7, updated_at = CURRENT_TIMESTAMP
    WHERE id = $1
    RETURNING ${SUPPLIER_PP_CONFIG_COLUMNS}
  `,
  updateStatus: `
    UPDATE supplier_pp_configs
    SET config_status = $2, updated_by = $3, updated_at = CURRENT_TIMESTAMP
    WHERE id = $1
    RETURNING ${SUPPLIER_PP_CONFIG_COLUMNS}
  `,
  findById: `
    SELECT ${SUPPLIER_PP_CONFIG_COLUMNS}
    FROM supplier_pp_configs
    WHERE id = $1
  `,
  findListItemById: `
    SELECT
      spc.id,
      o.id AS organization_id, o.organization_name, o.organization_code,
      spc.supplier_id, s.supplier_name,
      spc.item_id, i.item_name,
      spc.pp_rate, spc.effective_from, spc.config_status, spc.created_at
    FROM supplier_pp_configs spc
    JOIN organizations o ON o.id = spc.organization_id
    JOIN suppliers s ON s.id = spc.supplier_id
    JOIN items i ON i.id = spc.item_id
    WHERE spc.id = $1
  `,
  // Authorization check: is the config's owning organization one the user has an active
  // membership in? Used before any read/write on a specific config id.
  findByIdForUser: `
    SELECT spc.id, spc.organization_id, spc.tenant_id, spc.branch_id, spc.supplier_id, spc.item_id,
      spc.pp_rate, spc.effective_from, spc.config_status, spc.created_by, spc.updated_by,
      spc.created_at, spc.updated_at
    FROM supplier_pp_configs spc
    JOIN user_organization_memberships uom ON uom.organization_id = spc.organization_id
    WHERE spc.id = $1
      AND uom.user_id = $2
      AND uom.membership_status = 'active'
  `,
  // Authorization + business-rule check for config creation/edit: is this organization one the
  // user actually has an active membership in, and what is its current status?
  findAccessibleOrganizationForUser: `
    SELECT o.id, o.organization_code, o.organization_name, o.organization_status
    FROM organizations o
    JOIN user_organization_memberships uom ON uom.organization_id = o.id
    WHERE o.id = $1
      AND uom.user_id = $2
      AND uom.membership_status = 'active'
  `,
  // Read-only existence/ownership checks against the Supplier and Item modules' own tables -
  // mirrors discount.queries.ts reading customers/items directly rather than going through another
  // module's repository class (AGENTS.md rule #5 is about cross-module writes, not reads).
  findSupplierById: `
    SELECT id, organization_id, supplier_name, supplier_status
    FROM suppliers
    WHERE id = $1
  `,
  findItemById: `
    SELECT id, organization_id, item_name, item_status
    FROM items
    WHERE id = $1
  `,
  // The applicable PP rate for a supplier+item as of a given date: the latest active row whose
  // effective_from is on or before that date. Used by GRN (a different module) as a cross-module
  // read - permitted by AGENTS.md rule 5, which only forbids cross-module *writes*.
  findApplicableRate: `
    SELECT pp_rate, effective_from
    FROM supplier_pp_configs
    WHERE organization_id = $1
      AND supplier_id = $2
      AND item_id = $3
      AND config_status = 'active'
      AND effective_from <= $4::date
    ORDER BY effective_from DESC
    LIMIT 1
  `,
} as const;
