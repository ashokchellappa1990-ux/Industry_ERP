export const OrganizationAddressQueries = {
  create: `
    INSERT INTO addresses (organization_id, address_type_id, address_line_1, address_line_2, country_code, state_id, city, postal_code, landmark, is_primary)
    VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
    RETURNING id, organization_id, address_type_id, address_line_1, address_line_2, country_code, state_id, city, postal_code, landmark, is_primary, created_at, updated_at
  `,
  findAllByOrganizationId: `
    SELECT id, organization_id, address_type_id, address_line_1, address_line_2, country_code, state_id, city, postal_code, landmark, is_primary, created_at, updated_at
    FROM addresses
    WHERE organization_id = $1
    ORDER BY is_primary DESC, created_at ASC
  `,
  deleteAllByOrganizationId: `
    DELETE FROM addresses WHERE organization_id = $1
  `,
} as const;
