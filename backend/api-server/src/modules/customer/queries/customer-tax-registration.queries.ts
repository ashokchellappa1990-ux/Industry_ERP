export const CustomerTaxRegistrationQueries = {
  create: `
    INSERT INTO tax_registrations (customer_id, tax_type_id, registration_number, effective_date, expiry_date)
    VALUES ($1, $2, $3, $4, $5)
    RETURNING id, customer_id, tax_type_id, registration_number, effective_date, expiry_date, created_at, updated_at
  `,
  findAllByCustomerId: `
    SELECT id, customer_id, tax_type_id, registration_number, effective_date, expiry_date, created_at, updated_at
    FROM tax_registrations
    WHERE customer_id = $1
    ORDER BY created_at ASC
  `,
  deleteAllByCustomerId: `
    DELETE FROM tax_registrations WHERE customer_id = $1
  `,
  findDuplicateRegistrationNumberInOrganization: `
    SELECT tr.customer_id
    FROM tax_registrations tr
    JOIN customers c ON c.id = tr.customer_id
    WHERE c.organization_id = $1
      AND tr.tax_type_id = $2
      AND tr.registration_number = $3
      AND ($4::bigint IS NULL OR tr.customer_id != $4::bigint)
    LIMIT 1
  `,
} as const;
