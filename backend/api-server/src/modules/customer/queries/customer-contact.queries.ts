export const CustomerContactQueries = {
  create: `
    INSERT INTO contacts (customer_id, contact_person, designation, mobile_number, alternate_mobile_number, email, landline_number, is_primary)
    VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
    RETURNING id, customer_id, contact_person, designation, mobile_number, alternate_mobile_number, email, landline_number, is_primary, created_at, updated_at
  `,
  findAllByCustomerId: `
    SELECT id, customer_id, contact_person, designation, mobile_number, alternate_mobile_number, email, landline_number, is_primary, created_at, updated_at
    FROM contacts
    WHERE customer_id = $1
    ORDER BY is_primary DESC, created_at ASC
  `,
  deleteAllByCustomerId: `
    DELETE FROM contacts WHERE customer_id = $1
  `,
} as const;
