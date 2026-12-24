export const BranchAddressQueries = {
  create: `
    INSERT INTO addresses (branch_id, address_line_1, address_line_2, country_code, state_id, district, city, postal_code, latitude, longitude, is_primary)
    VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
    RETURNING id, branch_id, address_line_1, address_line_2, country_code, state_id, district, city, postal_code, latitude, longitude, is_primary, created_at, updated_at
  `,
  findAllByBranchId: `
    SELECT id, branch_id, address_line_1, address_line_2, country_code, state_id, district, city, postal_code, latitude, longitude, is_primary, created_at, updated_at
    FROM addresses
    WHERE branch_id = $1
    ORDER BY is_primary DESC, created_at ASC
  `,
  deleteAllByBranchId: `
    DELETE FROM addresses WHERE branch_id = $1
  `,
} as const;
