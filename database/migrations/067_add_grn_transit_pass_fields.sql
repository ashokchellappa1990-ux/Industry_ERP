-- Adds the Transit Pass sub-section to Goods Receipt Note, previously deferred in migration 066's
-- header comment ("A Transit Pass sub-section (reference no./qty-in-ton/value) - no such
-- configuration exists"). The user has since asked for it explicitly: a plain reference
-- number/quantity/value captured on the GRN itself, with no rate/ton configuration module behind
-- it (still out of scope) and no effect on the computed bill summary (grand_total is unchanged) -
-- purely informational fields alongside the rest of the GRN record.

ALTER TABLE grns
  ADD COLUMN transit_pass_ref_no VARCHAR(60),
  ADD COLUMN transit_pass_qty NUMERIC(14, 3),
  ADD COLUMN transit_pass_value NUMERIC(14, 2);
