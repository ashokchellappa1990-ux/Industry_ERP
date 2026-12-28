-- Adds standard numeric Chart of Accounts codes (Assets 1000s, Liabilities 2000s, Expenses 3000s)
-- alongside the existing symbolic account_code used internally by posting code. account_code stays
-- the only thing application code references (AccountCode union) - account_number is purely a
-- display/numbering convention for the read-only Chart of Accounts master page, which groups
-- accounts into a 2-level tree by account_type (the group headers - "Assets"/"Liabilities"/
-- "Expenses" - are synthesized in the frontend from account_type, not stored as their own rows,
-- since there are only 3 of them and no module posts against a group header itself).

ALTER TABLE chart_of_accounts ADD COLUMN account_number VARCHAR(10);

UPDATE chart_of_accounts SET account_number = CASE account_code
  WHEN 'CGST_INPUT_CREDIT' THEN '1010'
  WHEN 'SGST_INPUT_CREDIT' THEN '1020'
  WHEN 'IGST_INPUT_CREDIT' THEN '1030'
  WHEN 'ACCOUNTS_PAYABLE_TRADE_CREDITORS' THEN '2010'
  WHEN 'PURCHASE_GRN_CLEARING' THEN '3010'
  WHEN 'FREIGHT_EXPENSE' THEN '3020'
  WHEN 'OTHER_CHARGES_EXPENSE' THEN '3030'
  WHEN 'ROUND_OFF' THEN '3040'
END;

ALTER TABLE chart_of_accounts ALTER COLUMN account_number SET NOT NULL;
ALTER TABLE chart_of_accounts ADD CONSTRAINT uq_chart_of_accounts_org_account_number UNIQUE (organization_id, account_number);

COMMENT ON COLUMN chart_of_accounts.account_number IS 'Standard numeric Chart of Accounts code (1000s Assets, 2000s Liabilities, 3000s Expenses) - a display/sorting convention only; account_code remains the identifier posting code references.';
