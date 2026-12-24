-- Replaces the two independent booleans added in migration 058 (include_financial_year,
-- include_month) with a richer, user-configurable pair of settings: which single year/month token
-- appears in the generated number, and how often the sequence number resets - these two concerns
-- are independent (e.g. show MMYY but still reset every financial year), which two booleans could
-- not express (e.g. a combined "MMYY" token, or a monthly/calendar-year reset). Additive/alterative
-- changes on an already-started module (migration 055), not a new table, per AGENTS.md rule 8.

ALTER TABLE ref_number_settings RENAME COLUMN current_financial_year TO current_reset_period;

ALTER TABLE ref_number_settings ADD COLUMN year_month_format VARCHAR(20) NOT NULL DEFAULT 'FINANCIAL_YEAR';
ALTER TABLE ref_number_settings
  ADD CONSTRAINT ck_ref_number_settings_year_month_format
  CHECK (year_month_format IN ('NONE', 'MONTH', 'MONTH_YEAR', 'CALENDAR_YEAR', 'FINANCIAL_YEAR'));

ALTER TABLE ref_number_settings ADD COLUMN reset_frequency VARCHAR(20) NOT NULL DEFAULT 'FINANCIAL_YEAR';
ALTER TABLE ref_number_settings
  ADD CONSTRAINT ck_ref_number_settings_reset_frequency
  CHECK (reset_frequency IN ('NEVER', 'MONTHLY', 'CALENDAR_YEAR', 'FINANCIAL_YEAR'));

-- Backfill from the columns being replaced, before dropping them, so an organization that had
-- already turned on "Include Month" (migration 058) keeps an equivalent generated format.
UPDATE ref_number_settings SET year_month_format = 'MONTH' WHERE include_month = TRUE AND include_financial_year = FALSE;
UPDATE ref_number_settings SET year_month_format = 'NONE' WHERE include_month = FALSE AND include_financial_year = FALSE;
-- include_financial_year = TRUE rows (with or without include_month) keep the column default of
-- 'FINANCIAL_YEAR' - this module has no production data yet, so a combined FY+month display
-- (which the old two-boolean shape allowed but the new single-token shape does not) is not a case
-- that needs preserving.

ALTER TABLE ref_number_settings DROP COLUMN include_financial_year;
ALTER TABLE ref_number_settings DROP COLUMN include_month;

COMMENT ON COLUMN ref_number_settings.year_month_format IS 'Which single year/month token (if any) is inserted into the generated reference number, between the prefix and the zero-padded sequence number: NONE, MONTH (MM), MONTH_YEAR (MMYY), CALENDAR_YEAR (YYYY), or FINANCIAL_YEAR (YYYY-YYYY, April-March).';
COMMENT ON COLUMN ref_number_settings.reset_frequency IS 'How often next_number resets back to 1: NEVER (keeps incrementing forever), MONTHLY, CALENDAR_YEAR (every January 1st), or FINANCIAL_YEAR (every April 1st) - independent of year_month_format, so the displayed token and the reset cadence do not have to match.';
COMMENT ON COLUMN ref_number_settings.current_reset_period IS 'The period token (e.g. "2025-12" for MONTHLY, "2025" for CALENDAR_YEAR, "2025-2026" for FINANCIAL_YEAR, NULL when reset_frequency is NEVER) next_number was last issued against - a mismatch with the newly computed token for the configured reset_frequency triggers a reset to 1.';
