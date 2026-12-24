// Dynamic ORDER BY is built from STORAGE_LOCATION_LIST_SORTABLE_COLUMNS (a fixed, code-defined
// allowlist in storage-location.model.ts) - never from raw user input - per AGENTS.md's SQL
// safety rule. Every filter value itself is still a bound parameter.
//
// $8 (storageStructure) is 'branch' | 'warehouse' | NULL - translated to a warehouse_id IS
// (NOT) NULL condition rather than stored as its own column.

const STORAGE_LOCATION_LIST_SELECT = `
  SELECT
    sl.id, sl.storage_location_code, sl.storage_location_name,
    o.id AS organization_id, o.organization_name,
    b.id AS branch_id, b.branch_name,
    sl.warehouse_id, w.warehouse_name,
    slt.master_name AS storage_location_type_name,
    sl.capacity, uom.master_name AS capacity_uom_name,
    sl.storage_location_status, sl.created_at
  FROM storage_locations sl
  JOIN organizations o ON o.id = sl.organization_id
  JOIN branches b ON b.id = sl.branch_id
  LEFT JOIN warehouses w ON w.id = sl.warehouse_id
  JOIN common_masters slt ON slt.id = sl.storage_location_type_id
  LEFT JOIN common_masters uom ON uom.id = sl.capacity_uom_id
  JOIN user_organization_memberships uom_membership ON uom_membership.organization_id = sl.organization_id
  WHERE uom_membership.user_id = $1
    AND uom_membership.membership_status = 'active'
    AND ($2::text IS NULL OR
      sl.storage_location_code ILIKE $2 OR sl.storage_location_name ILIKE $2 OR
      o.organization_name ILIKE $2 OR b.branch_name ILIKE $2 OR b.branch_code ILIKE $2 OR
      w.warehouse_name ILIKE $2)
    AND ($3::bigint IS NULL OR sl.organization_id = $3::bigint)
    AND ($4::bigint IS NULL OR sl.branch_id = $4::bigint)
    AND ($5::bigint IS NULL OR sl.warehouse_id = $5::bigint)
    AND ($6::bigint IS NULL OR sl.storage_location_type_id = $6::bigint)
    AND ($7::varchar IS NULL OR sl.storage_location_status = $7::varchar)
    AND ($8::varchar IS NULL OR ($8::varchar = 'branch' AND sl.warehouse_id IS NULL) OR ($8::varchar = 'warehouse' AND sl.warehouse_id IS NOT NULL))
    AND ($9::date IS NULL OR sl.created_at::date >= $9::date)
    AND ($10::date IS NULL OR sl.created_at::date <= $10::date)
`;

export const StorageLocationQueries = {
  // orderByColumn is a SQL fragment from the allowlist, inlined directly (never a bound
  // parameter) - $11/$12 = LIMIT/OFFSET supplied positionally after the 10 filter params.
  list: (orderByColumn: string, direction: 'ASC' | 'DESC') => `
    ${STORAGE_LOCATION_LIST_SELECT}
    ORDER BY ${orderByColumn} ${direction}, sl.id ASC
    LIMIT $11 OFFSET $12
  `,
  count: `
    SELECT COUNT(*)::int AS total
    FROM storage_locations sl
    JOIN organizations o ON o.id = sl.organization_id
    JOIN branches b ON b.id = sl.branch_id
    LEFT JOIN warehouses w ON w.id = sl.warehouse_id
    JOIN common_masters slt ON slt.id = sl.storage_location_type_id
    LEFT JOIN common_masters uom ON uom.id = sl.capacity_uom_id
    JOIN user_organization_memberships uom_membership ON uom_membership.organization_id = sl.organization_id
    WHERE uom_membership.user_id = $1
      AND uom_membership.membership_status = 'active'
      AND ($2::text IS NULL OR
        sl.storage_location_code ILIKE $2 OR sl.storage_location_name ILIKE $2 OR
        o.organization_name ILIKE $2 OR b.branch_name ILIKE $2 OR b.branch_code ILIKE $2 OR
        w.warehouse_name ILIKE $2)
      AND ($3::bigint IS NULL OR sl.organization_id = $3::bigint)
      AND ($4::bigint IS NULL OR sl.branch_id = $4::bigint)
      AND ($5::bigint IS NULL OR sl.warehouse_id = $5::bigint)
      AND ($6::bigint IS NULL OR sl.storage_location_type_id = $6::bigint)
      AND ($7::varchar IS NULL OR sl.storage_location_status = $7::varchar)
      AND ($8::varchar IS NULL OR ($8::varchar = 'branch' AND sl.warehouse_id IS NULL) OR ($8::varchar = 'warehouse' AND sl.warehouse_id IS NOT NULL))
      AND ($9::date IS NULL OR sl.created_at::date >= $9::date)
      AND ($10::date IS NULL OR sl.created_at::date <= $10::date)
  `,
  summaryCounts: `
    SELECT
      COUNT(*)::int AS total,
      COUNT(*) FILTER (WHERE sl.storage_location_status = 'active')::int AS active,
      COUNT(*) FILTER (WHERE sl.storage_location_status = 'inactive')::int AS inactive
    FROM storage_locations sl
    JOIN user_organization_memberships uom ON uom.organization_id = sl.organization_id
    WHERE uom.user_id = $1
      AND uom.membership_status = 'active'
  `,
  create: `
    INSERT INTO storage_locations (
      organization_id, branch_id, warehouse_id, storage_location_code, storage_location_name,
      storage_location_type_id, description, parent_storage_location_id, capacity, capacity_uom_id,
      inventory_tracking_enabled, allow_multiple_products, allow_negative_stock, remarks,
      created_by, updated_by
    )
    VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $15)
    RETURNING id, organization_id, tenant_id, branch_id, warehouse_id, storage_location_code, storage_location_name,
      storage_location_type_id, description, parent_storage_location_id, capacity, capacity_uom_id,
      inventory_tracking_enabled, allow_multiple_products, allow_negative_stock, storage_location_status, remarks,
      created_by, updated_by, created_at, updated_at
  `,
  update: `
    UPDATE storage_locations
    SET branch_id = $2, warehouse_id = $3, storage_location_code = $4, storage_location_name = $5,
      storage_location_type_id = $6, description = $7, parent_storage_location_id = $8,
      capacity = $9, capacity_uom_id = $10, inventory_tracking_enabled = $11,
      allow_multiple_products = $12, allow_negative_stock = $13, storage_location_status = $14,
      remarks = $15, updated_by = $16, updated_at = CURRENT_TIMESTAMP
    WHERE id = $1
    RETURNING id, organization_id, tenant_id, branch_id, warehouse_id, storage_location_code, storage_location_name,
      storage_location_type_id, description, parent_storage_location_id, capacity, capacity_uom_id,
      inventory_tracking_enabled, allow_multiple_products, allow_negative_stock, storage_location_status, remarks,
      created_by, updated_by, created_at, updated_at
  `,
  updateStatus: `
    UPDATE storage_locations
    SET storage_location_status = $2, updated_by = $3, updated_at = CURRENT_TIMESTAMP
    WHERE id = $1
    RETURNING id, organization_id, tenant_id, branch_id, warehouse_id, storage_location_code, storage_location_name,
      storage_location_type_id, description, parent_storage_location_id, capacity, capacity_uom_id,
      inventory_tracking_enabled, allow_multiple_products, allow_negative_stock, storage_location_status, remarks,
      created_by, updated_by, created_at, updated_at
  `,
  findListItemById: `
    SELECT
      sl.id, sl.storage_location_code, sl.storage_location_name,
      o.id AS organization_id, o.organization_name,
      b.id AS branch_id, b.branch_name,
      sl.warehouse_id, w.warehouse_name,
      slt.master_name AS storage_location_type_name,
      sl.capacity, uom.master_name AS capacity_uom_name,
      sl.storage_location_status, sl.created_at
    FROM storage_locations sl
    JOIN organizations o ON o.id = sl.organization_id
    JOIN branches b ON b.id = sl.branch_id
    LEFT JOIN warehouses w ON w.id = sl.warehouse_id
    JOIN common_masters slt ON slt.id = sl.storage_location_type_id
    LEFT JOIN common_masters uom ON uom.id = sl.capacity_uom_id
    WHERE sl.id = $1
  `,
  findById: `
    SELECT id, organization_id, tenant_id, branch_id, warehouse_id, storage_location_code, storage_location_name,
      storage_location_type_id, description, parent_storage_location_id, capacity, capacity_uom_id,
      inventory_tracking_enabled, allow_multiple_products, allow_negative_stock, storage_location_status, remarks,
      created_by, updated_by, created_at, updated_at
    FROM storage_locations
    WHERE id = $1
  `,
  // Authorization check: is the storage location's owning organization one the user has an active
  // membership in? Used before any read/write on a specific storage location id.
  findByIdForUser: `
    SELECT sl.id, sl.organization_id, sl.tenant_id, sl.branch_id, sl.warehouse_id, sl.storage_location_code, sl.storage_location_name,
      sl.storage_location_type_id, sl.description, sl.parent_storage_location_id, sl.capacity, sl.capacity_uom_id,
      sl.inventory_tracking_enabled, sl.allow_multiple_products, sl.allow_negative_stock, sl.storage_location_status, sl.remarks,
      sl.created_by, sl.updated_by, sl.created_at, sl.updated_at
    FROM storage_locations sl
    JOIN user_organization_memberships uom ON uom.organization_id = sl.organization_id
    WHERE sl.id = $1
      AND uom.user_id = $2
      AND uom.membership_status = 'active'
  `,
  findActiveByBranchId: `
    SELECT id, storage_location_code, storage_location_name
    FROM storage_locations
    WHERE branch_id = $1
      AND storage_location_status = 'active'
    ORDER BY storage_location_name ASC
  `,
  findActiveByWarehouseId: `
    SELECT id, storage_location_code, storage_location_name
    FROM storage_locations
    WHERE warehouse_id = $1
      AND storage_location_status = 'active'
    ORDER BY storage_location_name ASC
  `,
  findParentCandidateById: `
    SELECT id, branch_id, warehouse_id, parent_storage_location_id, storage_location_status
    FROM storage_locations
    WHERE id = $1
  `,
  // Authorization + business-rule check for storage location creation/edit: is this organization
  // one the user actually has an active membership in, and what is its current status?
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
  findWarehouseById: `
    SELECT id, organization_id, branch_id, warehouse_name, warehouse_status
    FROM warehouses
    WHERE id = $1
  `,
} as const;
