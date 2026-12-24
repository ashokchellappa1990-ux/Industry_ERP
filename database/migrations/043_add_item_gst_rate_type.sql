-- Adds a Flat/Slab-based GST rate type to items, so a GST rate can either apply uniformly (flat)
-- or as a simple two-tier slab - one percentage up to a threshold amount, another above it. This
-- captures the item's own GST classification as master data only; no module yet reads these
-- columns to actually compute GST on a transaction (that belongs to a future Sales/Purchase
-- billing milestone, matching how standard_purchase_rate/standard_sales_rate are already
-- planning-only values with no transaction engine behind them yet).
--
-- gst_rate_percent (existing column) is reused for both modes: the flat rate when
-- gst_rate_type = 'flat', or the rate applicable up to gst_slab_threshold_amount when
-- gst_rate_type = 'slab' - so no separate "below threshold" column is needed.

ALTER TABLE items ADD COLUMN gst_rate_type VARCHAR(10) NOT NULL DEFAULT 'flat';
ALTER TABLE items ADD COLUMN gst_slab_threshold_amount NUMERIC(14, 2);
ALTER TABLE items ADD COLUMN gst_slab_above_rate_percent NUMERIC(5, 2);

ALTER TABLE items ADD CONSTRAINT ck_items_gst_rate_type CHECK (gst_rate_type IN ('flat', 'slab'));
ALTER TABLE items ADD CONSTRAINT ck_items_gst_slab_threshold_amount CHECK (gst_slab_threshold_amount IS NULL OR gst_slab_threshold_amount >= 0);
ALTER TABLE items ADD CONSTRAINT ck_items_gst_slab_above_rate_percent CHECK (
  gst_slab_above_rate_percent IS NULL OR (gst_slab_above_rate_percent >= 0 AND gst_slab_above_rate_percent <= 100)
);
-- When flat, the slab-only columns must stay empty; when slab, all three GST fields must be set
-- together (the below-threshold rate lives in the existing gst_rate_percent column).
ALTER TABLE items ADD CONSTRAINT ck_items_gst_slab_consistency CHECK (
  (gst_rate_type = 'flat' AND gst_slab_threshold_amount IS NULL AND gst_slab_above_rate_percent IS NULL)
  OR
  (gst_rate_type = 'slab' AND gst_rate_percent IS NOT NULL AND gst_slab_threshold_amount IS NOT NULL AND gst_slab_above_rate_percent IS NOT NULL)
);

COMMENT ON COLUMN items.gst_rate_type IS 'flat = gst_rate_percent applies to the whole value; slab = gst_rate_percent applies up to gst_slab_threshold_amount, gst_slab_above_rate_percent applies above it.';
COMMENT ON COLUMN items.gst_slab_threshold_amount IS 'Only meaningful when gst_rate_type = slab - the value above which gst_slab_above_rate_percent applies instead of gst_rate_percent.';
COMMENT ON COLUMN items.gst_slab_above_rate_percent IS 'Only meaningful when gst_rate_type = slab - the GST percentage applicable above gst_slab_threshold_amount.';
