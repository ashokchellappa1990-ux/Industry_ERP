export const ItemTaxSlabQueries = {
  create: `
    INSERT INTO item_tax_slabs (item_id, min_value, max_value, gst_percent, display_order)
    VALUES ($1, $2, $3, $4, $5)
    RETURNING id, item_id, min_value, max_value, gst_percent, display_order, created_at, updated_at
  `,
  findAllByItemId: `
    SELECT id, item_id, min_value, max_value, gst_percent, display_order, created_at, updated_at
    FROM item_tax_slabs
    WHERE item_id = $1
    ORDER BY display_order ASC, min_value ASC
  `,
  deleteAllByItemId: `
    DELETE FROM item_tax_slabs WHERE item_id = $1
  `,
} as const;
