export const WarehouseAddressQueries = {
  create: `
    INSERT INTO addresses (warehouse_id, address_line_1, address_line_2, country_code, state_id, district, city, postal_code, is_primary)
    VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
    RETURNING id, warehouse_id, address_line_1, address_line_2, country_code, state_id, district, city, postal_code, is_primary, created_at, updated_at
  `,
  findAllByWarehouseId: `
    SELECT id, warehouse_id, address_line_1, address_line_2, country_code, state_id, district, city, postal_code, is_primary, created_at, updated_at
    FROM addresses
    WHERE warehouse_id = $1
    ORDER BY is_primary DESC, created_at ASC
  `,
  deleteAllByWarehouseId: `
    DELETE FROM addresses WHERE warehouse_id = $1
  `,
} as const;
