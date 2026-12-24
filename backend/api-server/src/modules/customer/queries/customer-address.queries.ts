export const CustomerAddressQueries = {
  create: `
    INSERT INTO addresses (customer_id, address_line_1, address_line_2, country_code, state_id, district, city, postal_code, is_primary)
    VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
    RETURNING id, customer_id, address_line_1, address_line_2, country_code, state_id, district, city, postal_code, is_primary, created_at, updated_at
  `,
  findAllByCustomerId: `
    SELECT id, customer_id, address_line_1, address_line_2, country_code, state_id, district, city, postal_code, is_primary, created_at, updated_at
    FROM addresses
    WHERE customer_id = $1
    ORDER BY is_primary DESC, created_at ASC
  `,
  deleteAllByCustomerId: `
    DELETE FROM addresses WHERE customer_id = $1
  `,
} as const;
