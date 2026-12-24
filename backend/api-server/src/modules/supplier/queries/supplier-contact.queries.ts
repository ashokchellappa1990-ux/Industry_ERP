export const SupplierContactQueries = {
  create: `
    INSERT INTO contacts (supplier_id, contact_person, designation, mobile_number, alternate_mobile_number, email, landline_number, is_primary)
    VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
    RETURNING id, supplier_id, contact_person, designation, mobile_number, alternate_mobile_number, email, landline_number, is_primary, created_at, updated_at
  `,
  findAllBySupplierId: `
    SELECT id, supplier_id, contact_person, designation, mobile_number, alternate_mobile_number, email, landline_number, is_primary, created_at, updated_at
    FROM contacts
    WHERE supplier_id = $1
    ORDER BY is_primary DESC, created_at ASC
  `,
  deleteAllBySupplierId: `
    DELETE FROM contacts WHERE supplier_id = $1
  `,
} as const;
