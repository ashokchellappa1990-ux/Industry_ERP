-- Adds an optional "include current month" segment to reference number generation, alongside the
-- existing include_financial_year toggle (migration 055) - additive column on an already-started
-- module, not a new table, per AGENTS.md rule 8.

ALTER TABLE ref_number_settings ADD COLUMN include_month BOOLEAN NOT NULL DEFAULT FALSE;

COMMENT ON COLUMN ref_number_settings.include_month IS 'When true, the two-digit current calendar month (01-12) is inserted into the generated reference number, between the financial year segment (if included) and the zero-padded sequence number.';
