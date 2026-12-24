export const BranchContactQueries = {
  create: `
    INSERT INTO contacts (branch_id, contact_person, designation, mobile_number, alternate_mobile_number, email, landline_number, is_primary)
    VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
    RETURNING id, branch_id, contact_person, designation, mobile_number, alternate_mobile_number, email, landline_number, is_primary, created_at, updated_at
  `,
  findAllByBranchId: `
    SELECT id, branch_id, contact_person, designation, mobile_number, alternate_mobile_number, email, landline_number, is_primary, created_at, updated_at
    FROM contacts
    WHERE branch_id = $1
    ORDER BY is_primary DESC, created_at ASC
  `,
  deleteAllByBranchId: `
    DELETE FROM contacts WHERE branch_id = $1
  `,
} as const;
