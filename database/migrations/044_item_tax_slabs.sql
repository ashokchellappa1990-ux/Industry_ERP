-- Replaces the simple two-tier GST slab design (a single "up-to-threshold" rate plus a single
-- "above-threshold" rate stored directly on the items row - migration 043) with a proper one-to-
-- many tax slab table, since a single item's slab-based GST rate may need more than two tiers
-- (e.g. 0-5000 @ 5%, 5000-20000 @ 12%, above 20000 @ 18%). Each row is one tier: an inclusive
-- min_value, an optional max_value (NULL = "and above", meant for the topmost tier), and the
-- gst_percent applicable to that value range. Master-data definition only, same scope note as
-- migration 043 - nothing yet computes GST on a transaction from these rows.

ALTER TABLE items DROP CONSTRAINT ck_items_gst_slab_consistency;
ALTER TABLE items DROP CONSTRAINT ck_items_gst_slab_threshold_amount;
ALTER TABLE items DROP CONSTRAINT ck_items_gst_slab_above_rate_percent;
ALTER TABLE items DROP COLUMN gst_slab_threshold_amount;
ALTER TABLE items DROP COLUMN gst_slab_above_rate_percent;

-- Flat GST still uses gst_rate_percent directly on the item; slab-based GST now keeps its rates in
-- item_tax_slabs instead, so a slab-type item must leave this column NULL.
ALTER TABLE items ADD CONSTRAINT ck_items_gst_rate_type_consistency CHECK (
  gst_rate_type = 'flat' OR (gst_rate_type = 'slab' AND gst_rate_percent IS NULL)
);

CREATE TABLE item_tax_slabs (
  id BIGSERIAL,
  item_id BIGINT NOT NULL REFERENCES items(id) ON DELETE CASCADE,
  min_value NUMERIC(14, 2) NOT NULL DEFAULT 0,
  max_value NUMERIC(14, 2),
  gst_percent NUMERIC(5, 2) NOT NULL,
  display_order INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT pk_item_tax_slabs PRIMARY KEY (id),
  CONSTRAINT ck_item_tax_slabs_min_value CHECK (min_value >= 0),
  CONSTRAINT ck_item_tax_slabs_max_value CHECK (max_value IS NULL OR max_value > min_value),
  CONSTRAINT ck_item_tax_slabs_gst_percent CHECK (gst_percent >= 0 AND gst_percent <= 100)
);

CREATE INDEX idx_item_tax_slabs_item_id ON item_tax_slabs(item_id);

COMMENT ON TABLE item_tax_slabs IS 'One GST tax slab (min value, optional max value, GST percent) for an item whose gst_rate_type is slab. An item may have several slabs, ordered by display_order.';
