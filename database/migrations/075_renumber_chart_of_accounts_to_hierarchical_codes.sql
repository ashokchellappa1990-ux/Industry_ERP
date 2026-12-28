-- Renumbers chart_of_accounts.account_number from a flat 4-digit code to a 3-level hierarchical
-- numbering scheme (Group -> Subgroup -> Account), matching standard Chart of Accounts software
-- (e.g. 10000 Assets -> 11000 Duties & Taxes -> 11100 CGST Input Credit). Still purely a
-- display/sorting convention - account_code remains the only thing posting code references.
-- The group (first digit + 0000) and subgroup (first 2 digits + 000) levels are derived from this
-- same account_number string in the frontend, not stored as their own rows.

UPDATE chart_of_accounts SET account_number = CASE account_code
  WHEN 'CGST_INPUT_CREDIT' THEN '11100'
  WHEN 'SGST_INPUT_CREDIT' THEN '11200'
  WHEN 'IGST_INPUT_CREDIT' THEN '11300'
  WHEN 'ACCOUNTS_PAYABLE_TRADE_CREDITORS' THEN '21100'
  WHEN 'PURCHASE_GRN_CLEARING' THEN '31100'
  WHEN 'FREIGHT_EXPENSE' THEN '31200'
  WHEN 'OTHER_CHARGES_EXPENSE' THEN '31300'
  WHEN 'ROUND_OFF' THEN '31400'
END;

COMMENT ON COLUMN chart_of_accounts.account_number IS 'Standard hierarchical Chart of Accounts code: group (10000/20000/30000) -> subgroup (e.g. 11000) -> account (e.g. 11100) - a display/sorting convention only; account_code remains the identifier posting code references.';
