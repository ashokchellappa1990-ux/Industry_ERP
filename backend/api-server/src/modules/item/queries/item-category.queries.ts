export const ItemCategoryQueries = {
  // Full flat list for one organization - the frontend builds the indented tree client-side from
  // parent_category_id, which is pure display formatting, not business logic.
  listByOrganization: `
    SELECT id, organization_id, tenant_id, parent_category_id, category_name, category_code,
      description, display_order, is_active, created_at, updated_at
    FROM item_categories
    WHERE organization_id = $1
    ORDER BY display_order ASC, category_name ASC
  `,
  create: `
    INSERT INTO item_categories (organization_id, parent_category_id, category_name, category_code, created_by, updated_by)
    VALUES ($1, $2, $3, $4, $5, $5)
    RETURNING id, organization_id, tenant_id, parent_category_id, category_name, category_code,
      description, display_order, is_active, created_at, updated_at
  `,
  findById: `
    SELECT id, organization_id, tenant_id, parent_category_id, category_name, category_code,
      description, display_order, is_active, created_at, updated_at
    FROM item_categories
    WHERE id = $1
  `,
} as const;
