export const WarehouseContactQueries = {
  create: `
    INSERT INTO contacts (warehouse_id, contact_person, mobile_number, email, landline_number, is_primary)
    VALUES ($1, $2, $3, $4, $5, $6)
    RETURNING id, warehouse_id, contact_person, mobile_number, email, landline_number, is_primary, created_at, updated_at
  `,
  findAllByWarehouseId: `
    SELECT id, warehouse_id, contact_person, mobile_number, email, landline_number, is_primary, created_at, updated_at
    FROM contacts
    WHERE warehouse_id = $1
    ORDER BY is_primary DESC, created_at ASC
  `,
  deleteAllByWarehouseId: `
    DELETE FROM contacts WHERE warehouse_id = $1
  `,
} as const;
