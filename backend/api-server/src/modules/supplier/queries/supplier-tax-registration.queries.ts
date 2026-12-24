export const SupplierTaxRegistrationQueries = {
  create: `
    INSERT INTO tax_registrations (supplier_id, tax_type_id, registration_number, effective_date, expiry_date)
    VALUES ($1, $2, $3, $4, $5)
    RETURNING id, supplier_id, tax_type_id, registration_number, effective_date, expiry_date, created_at, updated_at
  `,
  findAllBySupplierId: `
    SELECT id, supplier_id, tax_type_id, registration_number, effective_date, expiry_date, created_at, updated_at
    FROM tax_registrations
    WHERE supplier_id = $1
    ORDER BY created_at ASC
  `,
  deleteAllBySupplierId: `
    DELETE FROM tax_registrations WHERE supplier_id = $1
  `,
  // Duplicate detection for PAN (and, in principle, any other tax type): is this exact
  // registration number already recorded against a *different* supplier in the same
  // organization? $4 is nullable so the same query works for both create (no supplier id yet)
  // and update (exclude the supplier being edited).
  findDuplicateRegistrationNumberInOrganization: `
    SELECT tr.supplier_id
    FROM tax_registrations tr
    JOIN suppliers s ON s.id = tr.supplier_id
    WHERE s.organization_id = $1
      AND tr.tax_type_id = $2
      AND tr.registration_number = $3
      AND ($4::bigint IS NULL OR tr.supplier_id != $4::bigint)
    LIMIT 1
  `,
} as const;
