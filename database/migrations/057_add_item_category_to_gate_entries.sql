-- The Setup page now captures a single Item Category (not per-line item/qty/uom) at gate entry
-- time for both Dispatch and RawMaterial entries - a simplification requested after the gate
-- entries module had already shipped, so this is an additive column on the existing table rather
-- than a new migration file for a brand-new module (AGENTS.md rule #8 only restricts new tables
-- for modules/milestones that haven't started yet). gate_entry_items (full item/qty/uom lines)
-- is left in place and still accepted by the API - just no longer driven from this page's UI.

ALTER TABLE gate_entries ADD COLUMN item_category_id BIGINT;

ALTER TABLE gate_entries
  ADD CONSTRAINT fk_gate_entries_item_category FOREIGN KEY (item_category_id) REFERENCES item_categories (id) ON DELETE RESTRICT;

COMMENT ON COLUMN gate_entries.item_category_id IS 'The broad category of material being dispatched/received, captured at gate entry time instead of per-line items - references the organization-scoped item_categories table (migration 042).';

CREATE INDEX idx_gate_entries_item_category_id ON gate_entries (item_category_id);
