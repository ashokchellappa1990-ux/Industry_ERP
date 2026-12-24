export const OrganizationContactQueries = {
  create: `
    INSERT INTO contacts (organization_id, contact_person, email, mobile_number, alternate_mobile_number, is_primary)
    VALUES ($1, $2, $3, $4, $5, $6)
    RETURNING id, organization_id, contact_person, email, mobile_number, alternate_mobile_number, is_primary, created_at, updated_at
  `,
  findAllByOrganizationId: `
    SELECT id, organization_id, contact_person, email, mobile_number, alternate_mobile_number, is_primary, created_at, updated_at
    FROM contacts
    WHERE organization_id = $1
    ORDER BY is_primary DESC, created_at ASC
  `,
  deleteAllByOrganizationId: `
    DELETE FROM contacts WHERE organization_id = $1
  `,
} as const;
