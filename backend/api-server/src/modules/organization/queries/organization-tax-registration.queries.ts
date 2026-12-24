export const OrganizationTaxRegistrationQueries = {
  create: `
    INSERT INTO tax_registrations (organization_id, tax_type_id, registration_number, registration_status_id, effective_date, expiry_date)
    VALUES ($1, $2, $3, $4, $5, $6)
    RETURNING id, organization_id, tax_type_id, registration_number, registration_status_id, effective_date, expiry_date, created_at, updated_at
  `,
  findAllByOrganizationId: `
    SELECT id, organization_id, tax_type_id, registration_number, registration_status_id, effective_date, expiry_date, created_at, updated_at
    FROM tax_registrations
    WHERE organization_id = $1
    ORDER BY created_at ASC
  `,
  deleteAllByOrganizationId: `
    DELETE FROM tax_registrations WHERE organization_id = $1
  `,
} as const;
