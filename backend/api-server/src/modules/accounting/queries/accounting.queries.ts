// chart_of_accounts/journal_entries/journal_entry_lines belong to this module - no cross-module
// writes here (AGENTS.md rule 5); this module is only ever called through accounting.service.ts
// by other modules' own services, never queried directly by them. The one exception is
// findAccessibleOrganizationForUser, a read-only cross-module join identical to the copy every
// other module keeps of itself, needed because this module now also serves the read-only Chart of
// Accounts master page.

export const AccountingQueries = {
  findAccessibleOrganizationForUser: `
    SELECT o.id, o.organization_code, o.organization_name, o.organization_status, o.tenant_id
    FROM organizations o
    JOIN user_organization_memberships uom ON uom.organization_id = o.id
    WHERE o.id = $1
      AND uom.user_id = $2
      AND uom.membership_status = 'active'
  `,

  // Bootstraps the fixed system accounts the first time an organization posts anything -
  // idempotent, so safe to call unconditionally before every journal entry (and before listing
  // the Chart of Accounts master page, so a brand-new organization still sees the full reference
  // list instead of an empty table).
  ensureChartOfAccounts: `
    INSERT INTO chart_of_accounts (organization_id, tenant_id, account_code, account_number, account_name, account_type, is_system_account)
    SELECT o.id, o.tenant_id, v.account_code, v.account_number, v.account_name, v.account_type, TRUE
    FROM organizations o
    CROSS JOIN (VALUES
      ('CGST_INPUT_CREDIT', '11100', 'CGST Input Credit', 'ASSET'),
      ('SGST_INPUT_CREDIT', '11200', 'SGST Input Credit', 'ASSET'),
      ('IGST_INPUT_CREDIT', '11300', 'IGST Input Credit', 'ASSET'),
      ('ACCOUNTS_PAYABLE_TRADE_CREDITORS', '21100', 'Accounts Payable - Trade Creditors', 'LIABILITY'),
      ('PURCHASE_GRN_CLEARING', '31100', 'Purchase / GRN Clearing', 'EXPENSE'),
      ('FREIGHT_EXPENSE', '31200', 'Freight Expense', 'EXPENSE'),
      ('OTHER_CHARGES_EXPENSE', '31300', 'Other Charges Expense', 'EXPENSE'),
      ('ROUND_OFF', '31400', 'Round Off', 'EXPENSE')
    ) AS v(account_code, account_number, account_name, account_type)
    WHERE o.id = $1
    ON CONFLICT (organization_id, account_code) DO NOTHING
  `,

  findChartOfAccounts: `
    SELECT id, account_code FROM chart_of_accounts WHERE organization_id = $1
  `,

  findAllChartOfAccounts: `
    SELECT id, account_code, account_number, account_name, account_type, is_system_account, created_at
    FROM chart_of_accounts
    WHERE organization_id = $1
    ORDER BY account_number ASC
  `,

  insertJournalEntry: `
    INSERT INTO journal_entries (
      organization_id, branch_id, entry_date, source_module, source_reference_id, reference_no,
      narration, is_reversal, reverses_journal_entry_id, created_by
    ) VALUES ($1, $2, CURRENT_TIMESTAMP, $3, $4, $5, $6, $7, $8, $9)
    RETURNING id
  `,

  insertJournalEntryLine: `
    INSERT INTO journal_entry_lines (journal_entry_id, line_order, account_id, debit_amount, credit_amount, supplier_id, description)
    VALUES ($1, $2, $3, $4, $5, $6, $7)
  `,

  findJournalEntryLinesWithAccountCode: `
    SELECT coa.account_code, jel.debit_amount, jel.credit_amount, jel.supplier_id, jel.description
    FROM journal_entry_lines jel
    JOIN chart_of_accounts coa ON coa.id = jel.account_id
    WHERE jel.journal_entry_id = $1
    ORDER BY jel.line_order ASC
  `,
};
