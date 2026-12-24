export const CustomerBankAccountQueries = {
  create: `
    INSERT INTO bank_accounts (
      customer_id, bank_name, bank_branch_name, account_holder_name, account_number, account_number_last4,
      account_type_id, ifsc_code, swift_code, micr_code, bank_address, country_code, currency_code,
      account_purpose_id, is_primary_account, account_status, remarks
    )
    VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17)
    RETURNING id, customer_id, bank_name, bank_branch_name, account_holder_name, account_number, account_number_last4,
      account_type_id, ifsc_code, swift_code, micr_code, bank_address, country_code, currency_code,
      account_purpose_id, is_primary_account, account_status, remarks, created_at, updated_at
  `,
  findAllByCustomerId: `
    SELECT
      ba.id, ba.customer_id, ba.bank_name, ba.bank_branch_name, ba.account_holder_name,
      ba.account_number, ba.account_number_last4, ba.account_type_id,
      at.master_name AS account_type_name,
      ba.ifsc_code, ba.swift_code, ba.micr_code, ba.bank_address, ba.country_code,
      c.name AS country_name,
      ba.currency_code, ba.account_purpose_id,
      ap.master_name AS account_purpose_name,
      ba.is_primary_account, ba.account_status, ba.remarks, ba.created_at, ba.updated_at
    FROM bank_accounts ba
    JOIN common_masters at ON at.id = ba.account_type_id
    JOIN common_masters ap ON ap.id = ba.account_purpose_id
    JOIN countries c ON c.iso2 = ba.country_code
    WHERE ba.customer_id = $1
    ORDER BY ba.is_primary_account DESC, ba.created_at ASC
  `,
  deleteAllByCustomerId: `
    DELETE FROM bank_accounts WHERE customer_id = $1
  `,
  findFullByIdForUser: `
    SELECT ba.id, ba.customer_id, ba.bank_name, ba.bank_branch_name, ba.account_holder_name,
      ba.account_number, ba.account_number_last4, ba.account_type_id, ba.ifsc_code, ba.swift_code,
      ba.micr_code, ba.bank_address, ba.country_code, ba.currency_code, ba.account_purpose_id,
      ba.is_primary_account, ba.account_status, ba.remarks, ba.created_at, ba.updated_at
    FROM bank_accounts ba
    JOIN customers cu ON cu.id = ba.customer_id
    JOIN user_organization_memberships uom ON uom.organization_id = cu.organization_id
    WHERE ba.id = $1
      AND uom.user_id = $2
      AND uom.membership_status = 'active'
  `,
} as const;
