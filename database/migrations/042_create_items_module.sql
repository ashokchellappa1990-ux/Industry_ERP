-- Item Master module: the catalogue of items an organization buys, stocks, sells or consumes.
-- Pure master-data definition only - no stock ledger, no transactions, no multi-warehouse
-- quantities (those are a future Inventory/Purchase/Sales milestone).
--
-- Item Type and Unit of Measure are system-wide, seed-only lookups, so they reuse the existing
-- generic common_masters table (migration 013) like every other dropdown in the app.
--
-- Item Category/Sub-category is different: it is business-specific (Organization A's categories
-- must never be visible/selectable to Organization B) and user-manageable (added inline from the
-- Item Master screen), so it gets its own dedicated, organization-scoped, self-referencing table
-- instead of a common_masters entry - a deliberate, documented deviation from the "common_masters
-- is seed-only, platform-wide" convention used everywhere else (see
-- documentation/database/DATABASE_STANDARDS.md).

-- Item Type
INSERT INTO common_masters (master_type, master_code, master_name, description, display_order) VALUES
    ('ITEM_TYPE', 'RAW_MATERIAL', 'Raw Material', 'Unprocessed input material', 1),
    ('ITEM_TYPE', 'SEMI_FINISHED', 'Semi-Finished Goods', 'Partially processed goods', 2),
    ('ITEM_TYPE', 'FINISHED_GOODS', 'Finished Goods', 'Fully processed, sellable goods', 3),
    ('ITEM_TYPE', 'CONSUMABLE', 'Consumable', 'Consumed during operations, not sold', 4),
    ('ITEM_TYPE', 'SPARE_PART', 'Spare Part', 'Maintenance/repair spare part', 5),
    ('ITEM_TYPE', 'PACKING_MATERIAL', 'Packing Material', 'Used to pack/ship other items', 6),
    ('ITEM_TYPE', 'SERVICE', 'Service', 'Non-physical service item', 7),
    ('ITEM_TYPE', 'ASSET', 'Asset', 'Capitalized asset item', 8),
    ('ITEM_TYPE', 'OTHER', 'Other', 'Other item type', 9)
ON CONFLICT (master_type, master_code) DO NOTHING;

-- Unit of Measure for items. Deliberately separate from CAPACITY_UOM (migration 033), which is
-- specific to warehouse/storage-location capacity.
INSERT INTO common_masters (master_type, master_code, master_name, description, display_order) VALUES
    ('UOM', 'NOS', 'Nos', 'Count of discrete units', 1),
    ('UOM', 'KG', 'Kilogram', 'Kilogram', 2),
    ('UOM', 'GM', 'Gram', 'Gram', 3),
    ('UOM', 'MT', 'Ton', 'Metric ton (1000 kg)', 4),
    ('UOM', 'LTR', 'Litre', 'Litre, for liquid volume', 5),
    ('UOM', 'ML', 'Millilitre', 'Millilitre', 6),
    ('UOM', 'MTR', 'Metre', 'Metre, for linear measurement', 7),
    ('UOM', 'SQM', 'Square Metre', 'Square metre, for area', 8),
    ('UOM', 'CUM', 'Cubic Metre', 'Cubic metre, for volume', 9),
    ('UOM', 'BOX', 'Box', 'Box', 10),
    ('UOM', 'BAG', 'Bag', 'Bag', 11),
    ('UOM', 'ROLL', 'Roll', 'Roll', 12),
    ('UOM', 'DOZEN', 'Dozen', 'Dozen (12 units)', 13),
    ('UOM', 'PAIR', 'Pair', 'Pair (2 units)', 14),
    ('UOM', 'SET', 'Set', 'Set', 15),
    ('UOM', 'OTHER', 'Other', 'Other unit of measure', 16)
ON CONFLICT (master_type, master_code) DO NOTHING;

CREATE TABLE item_categories (
  id BIGSERIAL,
  organization_id BIGINT NOT NULL,
  tenant_id BIGINT NOT NULL,
  parent_category_id BIGINT,
  category_name VARCHAR(150) NOT NULL,
  category_code VARCHAR(50) NOT NULL,
  description VARCHAR(500),
  display_order INTEGER NOT NULL DEFAULT 0,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_by BIGINT,
  updated_by BIGINT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT pk_item_categories PRIMARY KEY (id),
  CONSTRAINT fk_item_categories_organization FOREIGN KEY (organization_id) REFERENCES organizations (id) ON DELETE RESTRICT,
  CONSTRAINT fk_item_categories_tenant FOREIGN KEY (tenant_id) REFERENCES tenants (id) ON DELETE RESTRICT,
  CONSTRAINT fk_item_categories_parent FOREIGN KEY (parent_category_id) REFERENCES item_categories (id) ON DELETE RESTRICT,
  CONSTRAINT fk_item_categories_created_by FOREIGN KEY (created_by) REFERENCES users (id) ON DELETE SET NULL,
  CONSTRAINT fk_item_categories_updated_by FOREIGN KEY (updated_by) REFERENCES users (id) ON DELETE SET NULL
);

COMMENT ON TABLE item_categories IS 'Organization-scoped, unlimited-depth item category/sub-category tree. NOT a common_masters entry - see migration header for why. parent_category_id NULL = top-level category.';
COMMENT ON COLUMN item_categories.category_code IS 'Auto-slugged from category_name at creation time (e.g. AGGREGATES) - not user-entered, this hierarchy has no separate "code" concept.';

CREATE INDEX idx_item_categories_organization_id ON item_categories (organization_id);
CREATE INDEX idx_item_categories_tenant_id ON item_categories (tenant_id);
CREATE INDEX idx_item_categories_parent_category_id ON item_categories (parent_category_id);

-- A plain multi-column UNIQUE would not catch duplicate top-level names, since Postgres treats
-- multiple NULLs in a unique constraint as distinct - two partial unique indexes instead.
CREATE UNIQUE INDEX uq_item_categories_org_root_name ON item_categories (organization_id, category_name) WHERE parent_category_id IS NULL;
CREATE UNIQUE INDEX uq_item_categories_org_parent_name ON item_categories (organization_id, parent_category_id, category_name) WHERE parent_category_id IS NOT NULL;

CREATE OR REPLACE FUNCTION sync_item_category_tenant_id()
RETURNS TRIGGER AS $$
BEGIN
  SELECT tenant_id INTO NEW.tenant_id FROM organizations WHERE id = NEW.organization_id;

  IF NEW.tenant_id IS NULL THEN
    RAISE EXCEPTION 'organization % does not exist', NEW.organization_id;
  END IF;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_item_categories_sync_tenant
  BEFORE INSERT OR UPDATE OF organization_id ON item_categories
  FOR EACH ROW
  EXECUTE FUNCTION sync_item_category_tenant_id();

CREATE TABLE items (
  id BIGSERIAL,
  organization_id BIGINT NOT NULL,
  tenant_id BIGINT NOT NULL,
  branch_id BIGINT,
  item_type_id BIGINT NOT NULL,
  item_category_id BIGINT,
  base_uom_id BIGINT NOT NULL,
  item_code VARCHAR(30) NOT NULL,
  item_name VARCHAR(150) NOT NULL,
  display_name VARCHAR(150),
  brand_name VARCHAR(100),
  short_description VARCHAR(500),
  hsn_code VARCHAR(8),
  gst_rate_percent NUMERIC(5, 2),
  is_stock_item BOOLEAN NOT NULL DEFAULT TRUE,
  reorder_level NUMERIC(14, 2),
  minimum_stock_level NUMERIC(14, 2),
  maximum_stock_level NUMERIC(14, 2),
  standard_purchase_rate NUMERIC(14, 2),
  standard_sales_rate NUMERIC(14, 2),
  currency_code VARCHAR(3),
  image_file_name VARCHAR(255),
  image_mime_type VARCHAR(100),
  image_size_bytes INTEGER,
  item_status VARCHAR(20) NOT NULL DEFAULT 'active',
  remarks VARCHAR(500),
  created_by BIGINT,
  updated_by BIGINT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT pk_items PRIMARY KEY (id),
  CONSTRAINT uq_items_org_code UNIQUE (organization_id, item_code),
  CONSTRAINT ck_items_status CHECK (item_status IN ('active', 'inactive')),
  CONSTRAINT ck_items_gst_rate CHECK (gst_rate_percent IS NULL OR (gst_rate_percent >= 0 AND gst_rate_percent <= 100)),
  CONSTRAINT ck_items_reorder_level CHECK (reorder_level IS NULL OR reorder_level >= 0),
  CONSTRAINT ck_items_minimum_stock_level CHECK (minimum_stock_level IS NULL OR minimum_stock_level >= 0),
  CONSTRAINT ck_items_maximum_stock_level CHECK (maximum_stock_level IS NULL OR maximum_stock_level >= 0),
  CONSTRAINT ck_items_stock_level_range CHECK (
    minimum_stock_level IS NULL OR maximum_stock_level IS NULL OR maximum_stock_level >= minimum_stock_level
  ),
  CONSTRAINT ck_items_standard_purchase_rate CHECK (standard_purchase_rate IS NULL OR standard_purchase_rate >= 0),
  CONSTRAINT ck_items_standard_sales_rate CHECK (standard_sales_rate IS NULL OR standard_sales_rate >= 0),
  CONSTRAINT fk_items_organization FOREIGN KEY (organization_id) REFERENCES organizations (id) ON DELETE RESTRICT,
  CONSTRAINT fk_items_tenant FOREIGN KEY (tenant_id) REFERENCES tenants (id) ON DELETE RESTRICT,
  CONSTRAINT fk_items_branch FOREIGN KEY (branch_id) REFERENCES branches (id) ON DELETE RESTRICT,
  CONSTRAINT fk_items_item_type FOREIGN KEY (item_type_id) REFERENCES common_masters (id) ON DELETE RESTRICT,
  CONSTRAINT fk_items_item_category FOREIGN KEY (item_category_id) REFERENCES item_categories (id) ON DELETE RESTRICT,
  CONSTRAINT fk_items_base_uom FOREIGN KEY (base_uom_id) REFERENCES common_masters (id) ON DELETE RESTRICT,
  CONSTRAINT fk_items_created_by FOREIGN KEY (created_by) REFERENCES users (id) ON DELETE SET NULL,
  CONSTRAINT fk_items_updated_by FOREIGN KEY (updated_by) REFERENCES users (id) ON DELETE SET NULL
);

COMMENT ON TABLE items IS 'Item/Product Master: pure master-data definition of an item an organization buys, stocks, sells or consumes. No stock ledger/transactions - those are a future Inventory milestone. branch_id is nullable: NULL = available to the whole organization, a set value scopes it to one specific branch, matching Customer/Supplier''s "Associated With" pattern.';
COMMENT ON COLUMN items.branch_id IS 'NULL = available to the whole organization ("Associated With: Whole Organization"). A future branch-scoped item lookup must match branch_id = :branchId OR branch_id IS NULL, not strict equality.';
COMMENT ON COLUMN items.hsn_code IS 'India HSN/SAC classification code - 4, 6 or 8 digits. Optional, validated at the API layer (format only, no external GST-portal lookup).';
COMMENT ON COLUMN items.currency_code IS 'Free-text ISO 4217 code validated against the CURRENCY common master at the API layer - no FK constraint, matching customers.currency_code/suppliers.currency_code.';
COMMENT ON COLUMN items.reorder_level IS 'Static stock-planning threshold only - no stock ledger exists yet to compare it against.';

CREATE INDEX idx_items_organization_id ON items (organization_id);
CREATE INDEX idx_items_tenant_id ON items (tenant_id);
CREATE INDEX idx_items_branch_id ON items (branch_id);
CREATE INDEX idx_items_item_type_id ON items (item_type_id);
CREATE INDEX idx_items_item_category_id ON items (item_category_id);
CREATE INDEX idx_items_item_status ON items (item_status);

CREATE OR REPLACE FUNCTION sync_item_tenant_id()
RETURNS TRIGGER AS $$
BEGIN
  SELECT tenant_id INTO NEW.tenant_id FROM organizations WHERE id = NEW.organization_id;

  IF NEW.tenant_id IS NULL THEN
    RAISE EXCEPTION 'organization % does not exist', NEW.organization_id;
  END IF;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_items_sync_tenant
  BEFORE INSERT OR UPDATE OF organization_id ON items
  FOR EACH ROW
  EXECUTE FUNCTION sync_item_tenant_id();
