// Dynamic ORDER BY is built from ITEM_LIST_SORTABLE_COLUMNS (a fixed, code-defined allowlist in
// item.model.ts) - never from raw user input - per AGENTS.md's SQL safety rule. Every filter
// value itself is still a bound parameter.

const ITEM_LIST_SELECT = `
  SELECT
    i.id, i.item_code, i.item_name, i.display_name,
    o.id AS organization_id, o.organization_name, o.organization_code,
    i.branch_id, b.branch_name,
    it.master_name AS item_type_name,
    ic.category_name AS item_category_name,
    uom.master_name AS base_uom_name,
    i.is_stock_item, i.item_status, i.gst_rate_percent, i.created_at
  FROM items i
  JOIN organizations o ON o.id = i.organization_id
  LEFT JOIN branches b ON b.id = i.branch_id
  JOIN common_masters it ON it.id = i.item_type_id
  LEFT JOIN item_categories ic ON ic.id = i.item_category_id
  JOIN common_masters uom ON uom.id = i.base_uom_id
  JOIN user_organization_memberships uom_access ON uom_access.organization_id = i.organization_id
  WHERE uom_access.user_id = $1
    AND uom_access.membership_status = 'active'
    AND ($2::text IS NULL OR
      i.item_code ILIKE $2 OR i.item_name ILIKE $2 OR i.display_name ILIKE $2 OR i.brand_name ILIKE $2 OR
      o.organization_name ILIKE $2 OR o.organization_code ILIKE $2)
    AND ($3::bigint IS NULL OR i.organization_id = $3::bigint)
    AND ($4::bigint IS NULL OR i.branch_id = $4::bigint)
    AND ($5::bigint IS NULL OR i.item_type_id = $5::bigint)
    AND ($6::bigint IS NULL OR i.item_category_id = $6::bigint)
    AND ($7::varchar IS NULL OR
      ($7::varchar = 'organization' AND i.branch_id IS NULL) OR
      ($7::varchar = 'branch' AND i.branch_id IS NOT NULL))
    AND ($8::varchar IS NULL OR i.item_status = $8::varchar)
    AND ($9::date IS NULL OR i.created_at::date >= $9::date)
    AND ($10::date IS NULL OR i.created_at::date <= $10::date)
`;

const ITEM_LIST_COUNT = `
  SELECT COUNT(*)::int AS total
  FROM items i
  JOIN organizations o ON o.id = i.organization_id
  LEFT JOIN branches b ON b.id = i.branch_id
  JOIN common_masters it ON it.id = i.item_type_id
  LEFT JOIN item_categories ic ON ic.id = i.item_category_id
  JOIN common_masters uom ON uom.id = i.base_uom_id
  JOIN user_organization_memberships uom_access ON uom_access.organization_id = i.organization_id
  WHERE uom_access.user_id = $1
    AND uom_access.membership_status = 'active'
    AND ($2::text IS NULL OR
      i.item_code ILIKE $2 OR i.item_name ILIKE $2 OR i.display_name ILIKE $2 OR i.brand_name ILIKE $2 OR
      o.organization_name ILIKE $2 OR o.organization_code ILIKE $2)
    AND ($3::bigint IS NULL OR i.organization_id = $3::bigint)
    AND ($4::bigint IS NULL OR i.branch_id = $4::bigint)
    AND ($5::bigint IS NULL OR i.item_type_id = $5::bigint)
    AND ($6::bigint IS NULL OR i.item_category_id = $6::bigint)
    AND ($7::varchar IS NULL OR
      ($7::varchar = 'organization' AND i.branch_id IS NULL) OR
      ($7::varchar = 'branch' AND i.branch_id IS NOT NULL))
    AND ($8::varchar IS NULL OR i.item_status = $8::varchar)
    AND ($9::date IS NULL OR i.created_at::date >= $9::date)
    AND ($10::date IS NULL OR i.created_at::date <= $10::date)
`;

const ITEM_COLUMNS = `
  id, organization_id, tenant_id, branch_id, item_type_id, item_category_id, base_uom_id,
  item_code, item_name, display_name, brand_name, short_description, hsn_code, gst_rate_type,
  gst_rate_percent, is_stock_item, reorder_level, minimum_stock_level, maximum_stock_level,
  standard_purchase_rate, standard_sales_rate, currency_code, image_file_name, image_mime_type,
  image_size_bytes, item_status, remarks, created_by, updated_by, created_at, updated_at
`;

export const ItemQueries = {
  // orderByColumn/direction come only from the fixed allowlist, interpolated directly (not bound -
  // there is no $N for them); $11/$12 are the bound LIMIT/OFFSET values.
  list: (orderByColumn: string, direction: 'ASC' | 'DESC') => `
    ${ITEM_LIST_SELECT}
    ORDER BY ${orderByColumn} ${direction}, i.id ASC
    LIMIT $11 OFFSET $12
  `,
  count: ITEM_LIST_COUNT,
  summaryCounts: `
    SELECT
      COUNT(*)::int AS total,
      COUNT(*) FILTER (WHERE i.item_status = 'active')::int AS active,
      COUNT(*) FILTER (WHERE i.item_status = 'inactive')::int AS inactive
    FROM items i
    JOIN user_organization_memberships uom ON uom.organization_id = i.organization_id
    WHERE uom.user_id = $1
      AND uom.membership_status = 'active'
  `,
  create: `
    INSERT INTO items (
      organization_id, branch_id, item_type_id, item_category_id, base_uom_id, item_code, item_name,
      display_name, brand_name, short_description, hsn_code, gst_rate_type, gst_rate_percent,
      is_stock_item, reorder_level, minimum_stock_level, maximum_stock_level,
      standard_purchase_rate, standard_sales_rate, currency_code, remarks, created_by, updated_by
    )
    VALUES (
      $1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19, $20, $21,
      $22, $22
    )
    RETURNING ${ITEM_COLUMNS}
  `,
  update: `
    UPDATE items
    SET branch_id = $2, item_type_id = $3, item_category_id = $4, base_uom_id = $5, item_code = $6,
      item_name = $7, display_name = $8, brand_name = $9, short_description = $10, hsn_code = $11,
      gst_rate_type = $12, gst_rate_percent = $13, is_stock_item = $14, reorder_level = $15,
      minimum_stock_level = $16, maximum_stock_level = $17, standard_purchase_rate = $18,
      standard_sales_rate = $19, currency_code = $20, item_status = $21, remarks = $22,
      updated_by = $23, updated_at = CURRENT_TIMESTAMP
    WHERE id = $1
    RETURNING ${ITEM_COLUMNS}
  `,
  updateStatus: `
    UPDATE items
    SET item_status = $2, updated_by = $3, updated_at = CURRENT_TIMESTAMP
    WHERE id = $1
    RETURNING ${ITEM_COLUMNS}
  `,
  updateImageMeta: `
    UPDATE items
    SET image_file_name = $2, image_mime_type = $3, image_size_bytes = $4, updated_at = CURRENT_TIMESTAMP
    WHERE id = $1
  `,
  findListItemById: `
    SELECT
      i.id, i.item_code, i.item_name, i.display_name,
      o.id AS organization_id, o.organization_name, o.organization_code,
      i.branch_id, b.branch_name,
      it.master_name AS item_type_name,
      ic.category_name AS item_category_name,
      uom.master_name AS base_uom_name,
      i.is_stock_item, i.item_status, i.created_at
    FROM items i
    JOIN organizations o ON o.id = i.organization_id
    LEFT JOIN branches b ON b.id = i.branch_id
    JOIN common_masters it ON it.id = i.item_type_id
    LEFT JOIN item_categories ic ON ic.id = i.item_category_id
    JOIN common_masters uom ON uom.id = i.base_uom_id
    WHERE i.id = $1
  `,
  findById: `
    SELECT ${ITEM_COLUMNS}
    FROM items
    WHERE id = $1
  `,
  // Authorization check: is the item's owning organization one the user has an active membership
  // in? Used before any read/write on a specific item id.
  findByIdForUser: `
    SELECT i.id, i.organization_id, i.tenant_id, i.branch_id, i.item_type_id, i.item_category_id, i.base_uom_id,
      i.item_code, i.item_name, i.display_name, i.brand_name, i.short_description, i.hsn_code, i.gst_rate_type,
      i.gst_rate_percent, i.is_stock_item, i.reorder_level, i.minimum_stock_level, i.maximum_stock_level,
      i.standard_purchase_rate, i.standard_sales_rate, i.currency_code, i.image_file_name, i.image_mime_type,
      i.image_size_bytes, i.item_status, i.remarks, i.created_by, i.updated_by, i.created_at, i.updated_at
    FROM items i
    JOIN user_organization_memberships uom ON uom.organization_id = i.organization_id
    WHERE i.id = $1
      AND uom.user_id = $2
      AND uom.membership_status = 'active'
  `,
  // Authorization + business-rule check for item creation/edit: is this organization one the user
  // actually has an active membership in, and what is its current status?
  findAccessibleOrganizationForUser: `
    SELECT o.id, o.organization_code, o.organization_name, o.organization_status
    FROM organizations o
    JOIN user_organization_memberships uom ON uom.organization_id = o.id
    WHERE o.id = $1
      AND uom.user_id = $2
      AND uom.membership_status = 'active'
  `,
  // Branch scope check for the "Associated With: Specific Branch" case: the chosen branch must
  // belong to the same organization as the item.
  findBranchById: `
    SELECT id, organization_id, branch_name, branch_status
    FROM branches
    WHERE id = $1
  `,
} as const;
