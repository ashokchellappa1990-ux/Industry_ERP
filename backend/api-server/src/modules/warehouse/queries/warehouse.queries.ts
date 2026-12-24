// Dynamic ORDER BY is built from WAREHOUSE_LIST_SORTABLE_COLUMNS (a fixed, code-defined allowlist
// in warehouse.model.ts) - never from raw user input - per AGENTS.md's SQL safety rule. Every
// filter value itself is still a bound parameter.

// Every warehouse is guaranteed to have exactly one primary address row (enforced by
// warehouse.service.ts at creation/update time), so this is a plain INNER JOIN, the same way
// branch.queries.ts joins its own primary address.
const WAREHOUSE_LIST_SELECT = `
  SELECT
    w.id, w.warehouse_code, w.warehouse_name,
    o.id AS organization_id, o.organization_name, o.organization_code,
    b.id AS branch_id, b.branch_name, b.branch_code,
    wt.master_name AS warehouse_type_name,
    addr.city, w.is_default, w.warehouse_status, w.created_at
  FROM warehouses w
  JOIN organizations o ON o.id = w.organization_id
  JOIN branches b ON b.id = w.branch_id
  JOIN common_masters wt ON wt.id = w.warehouse_type_id
  JOIN addresses addr ON addr.warehouse_id = w.id AND addr.is_primary = true
  JOIN user_organization_memberships uom ON uom.organization_id = w.organization_id
  WHERE uom.user_id = $1
    AND uom.membership_status = 'active'
    AND ($2::text IS NULL OR
      w.warehouse_code ILIKE $2 OR w.warehouse_name ILIKE $2 OR
      o.organization_name ILIKE $2 OR o.organization_code ILIKE $2 OR
      b.branch_name ILIKE $2 OR b.branch_code ILIKE $2 OR
      addr.city ILIKE $2)
    AND ($3::bigint IS NULL OR w.organization_id = $3::bigint)
    AND ($4::bigint IS NULL OR w.branch_id = $4::bigint)
    AND ($5::bigint IS NULL OR w.warehouse_type_id = $5::bigint)
    AND ($6::varchar IS NULL OR w.warehouse_status = $6::varchar)
    AND ($7::boolean IS NULL OR w.is_default = $7::boolean)
    AND ($8::date IS NULL OR w.created_at::date >= $8::date)
    AND ($9::date IS NULL OR w.created_at::date <= $9::date)
`;

export const WarehouseQueries = {
  // $10 = sort fragment from the allowlist, $11/$12 = LIMIT/OFFSET supplied positionally.
  list: (orderByColumn: string, direction: 'ASC' | 'DESC') => `
    ${WAREHOUSE_LIST_SELECT}
    ORDER BY ${orderByColumn} ${direction}, w.id ASC
    LIMIT $10 OFFSET $11
  `,
  count: `
    SELECT COUNT(*)::int AS total
    FROM warehouses w
    JOIN organizations o ON o.id = w.organization_id
    JOIN branches b ON b.id = w.branch_id
    JOIN common_masters wt ON wt.id = w.warehouse_type_id
    JOIN addresses addr ON addr.warehouse_id = w.id AND addr.is_primary = true
    JOIN user_organization_memberships uom ON uom.organization_id = w.organization_id
    WHERE uom.user_id = $1
      AND uom.membership_status = 'active'
      AND ($2::text IS NULL OR
        w.warehouse_code ILIKE $2 OR w.warehouse_name ILIKE $2 OR
        o.organization_name ILIKE $2 OR o.organization_code ILIKE $2 OR
        b.branch_name ILIKE $2 OR b.branch_code ILIKE $2 OR
        addr.city ILIKE $2)
      AND ($3::bigint IS NULL OR w.organization_id = $3::bigint)
      AND ($4::bigint IS NULL OR w.branch_id = $4::bigint)
      AND ($5::bigint IS NULL OR w.warehouse_type_id = $5::bigint)
      AND ($6::varchar IS NULL OR w.warehouse_status = $6::varchar)
      AND ($7::boolean IS NULL OR w.is_default = $7::boolean)
      AND ($8::date IS NULL OR w.created_at::date >= $8::date)
      AND ($9::date IS NULL OR w.created_at::date <= $9::date)
  `,
  summaryCounts: `
    SELECT
      COUNT(*)::int AS total,
      COUNT(*) FILTER (WHERE w.warehouse_status = 'active')::int AS active,
      COUNT(*) FILTER (WHERE w.warehouse_status = 'inactive')::int AS inactive
    FROM warehouses w
    JOIN user_organization_memberships uom ON uom.organization_id = w.organization_id
    WHERE uom.user_id = $1
      AND uom.membership_status = 'active'
  `,
  create: `
    INSERT INTO warehouses (
      organization_id, branch_id, warehouse_code, warehouse_name, warehouse_type_id,
      warehouse_description, is_default, storage_location_tracking_enabled, allow_multiple_products,
      allow_negative_stock, capacity, capacity_uom_id, remarks, created_by, updated_by
    )
    VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $14)
    RETURNING id, organization_id, tenant_id, branch_id, warehouse_code, warehouse_name, warehouse_type_id,
      warehouse_description, is_default, storage_location_tracking_enabled, allow_multiple_products,
      allow_negative_stock, capacity, capacity_uom_id, warehouse_status, remarks, created_by, updated_by, created_at, updated_at
  `,
  update: `
    UPDATE warehouses
    SET branch_id = $2, warehouse_code = $3, warehouse_name = $4, warehouse_type_id = $5,
      warehouse_description = $6, is_default = $7, storage_location_tracking_enabled = $8,
      allow_multiple_products = $9, allow_negative_stock = $10, capacity = $11, capacity_uom_id = $12,
      warehouse_status = $13, remarks = $14, updated_by = $15, updated_at = CURRENT_TIMESTAMP
    WHERE id = $1
    RETURNING id, organization_id, tenant_id, branch_id, warehouse_code, warehouse_name, warehouse_type_id,
      warehouse_description, is_default, storage_location_tracking_enabled, allow_multiple_products,
      allow_negative_stock, capacity, capacity_uom_id, warehouse_status, remarks, created_by, updated_by, created_at, updated_at
  `,
  updateStatus: `
    UPDATE warehouses
    SET warehouse_status = $2, updated_by = $3, updated_at = CURRENT_TIMESTAMP
    WHERE id = $1
    RETURNING id, organization_id, tenant_id, branch_id, warehouse_code, warehouse_name, warehouse_type_id,
      warehouse_description, is_default, storage_location_tracking_enabled, allow_multiple_products,
      allow_negative_stock, capacity, capacity_uom_id, warehouse_status, remarks, created_by, updated_by, created_at, updated_at
  `,
  findListItemById: `
    SELECT
      w.id, w.warehouse_code, w.warehouse_name,
      o.id AS organization_id, o.organization_name, o.organization_code,
      b.id AS branch_id, b.branch_name, b.branch_code,
      wt.master_name AS warehouse_type_name,
      addr.city, w.is_default, w.warehouse_status, w.created_at
    FROM warehouses w
    JOIN organizations o ON o.id = w.organization_id
    JOIN branches b ON b.id = w.branch_id
    JOIN common_masters wt ON wt.id = w.warehouse_type_id
    JOIN addresses addr ON addr.warehouse_id = w.id AND addr.is_primary = true
    WHERE w.id = $1
  `,
  findById: `
    SELECT id, organization_id, tenant_id, branch_id, warehouse_code, warehouse_name, warehouse_type_id,
      warehouse_description, is_default, storage_location_tracking_enabled, allow_multiple_products,
      allow_negative_stock, capacity, capacity_uom_id, warehouse_status, remarks, created_by, updated_by, created_at, updated_at
    FROM warehouses
    WHERE id = $1
  `,
  // Authorization check: is the warehouse's owning organization one the user has an active
  // membership in? Used before any read/write on a specific warehouse id.
  findByIdForUser: `
    SELECT w.id, w.organization_id, w.tenant_id, w.branch_id, w.warehouse_code, w.warehouse_name, w.warehouse_type_id,
      w.warehouse_description, w.is_default, w.storage_location_tracking_enabled, w.allow_multiple_products,
      w.allow_negative_stock, w.capacity, w.capacity_uom_id, w.warehouse_status, w.remarks, w.created_by, w.updated_by, w.created_at, w.updated_at
    FROM warehouses w
    JOIN user_organization_memberships uom ON uom.organization_id = w.organization_id
    WHERE w.id = $1
      AND uom.user_id = $2
      AND uom.membership_status = 'active'
  `,
  findActiveByBranchId: `
    SELECT id, warehouse_code, warehouse_name
    FROM warehouses
    WHERE branch_id = $1
      AND warehouse_status = 'active'
    ORDER BY warehouse_name ASC
  `,
  countStorageLocations: `
    SELECT COUNT(*)::int AS total
    FROM storage_locations
    WHERE warehouse_id = $1
  `,
  // Run before inserting/updating a warehouse with isDefault = true, so the new default replaces
  // the old one instead of being rejected by uq_warehouses_branch_default.
  clearOtherDefaultWarehouses: `
    UPDATE warehouses
    SET is_default = FALSE, updated_at = CURRENT_TIMESTAMP
    WHERE branch_id = $1
      AND is_default = TRUE
      AND ($2::bigint IS NULL OR id <> $2::bigint)
  `,
  // Authorization + business-rule check for warehouse creation/edit: is this organization one the
  // user actually has an active membership in, and what is its current status?
  findAccessibleOrganizationForUser: `
    SELECT o.id, o.organization_code, o.organization_name, o.organization_status
    FROM organizations o
    JOIN user_organization_memberships uom ON uom.organization_id = o.id
    WHERE o.id = $1
      AND uom.user_id = $2
      AND uom.membership_status = 'active'
  `,
  findBranchById: `
    SELECT id, organization_id, branch_code, branch_name, branch_status
    FROM branches
    WHERE id = $1
  `,
} as const;
