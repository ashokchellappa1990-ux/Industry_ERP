export const BranchTaxRegistrationQueries = {
  create: `
    INSERT INTO tax_registrations (branch_id, tax_type_id, registration_number, effective_date, expiry_date)
    VALUES ($1, $2, $3, $4, $5)
    RETURNING id, branch_id, tax_type_id, registration_number, effective_date, expiry_date, created_at, updated_at
  `,
  findAllByBranchId: `
    SELECT id, branch_id, tax_type_id, registration_number, effective_date, expiry_date, created_at, updated_at
    FROM tax_registrations
    WHERE branch_id = $1
    ORDER BY created_at ASC
  `,
  deleteAllByBranchId: `
    DELETE FROM tax_registrations WHERE branch_id = $1
  `,
  findDuplicateRegistrationNumberInOrganization: `
    SELECT tr.branch_id
    FROM tax_registrations tr
    JOIN branches b ON b.id = tr.branch_id
    WHERE b.organization_id = $1
      AND tr.tax_type_id = $2
      AND tr.registration_number = $3
      AND ($4::bigint IS NULL OR tr.branch_id != $4::bigint)
    LIMIT 1
  `,
} as const;
