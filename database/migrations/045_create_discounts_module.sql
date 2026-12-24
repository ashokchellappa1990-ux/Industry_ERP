-- Discount Master module: a reusable pricing-discount definition that a future Sales/Billing
-- milestone will look up and apply to an invoice/order line. Pure master-data definition only -
-- no module yet computes or applies a discount to any real transaction (matching how
-- items.gst_rate_type/gst_rate_percent are planning-only values with no billing engine behind
-- them yet).
--
-- Four scopes, covering every combination of "specific customer or all" x "specific item or all":
--   general       - customer_id NULL, item_id NULL   (all customers, all products)
--   customer      - customer_id set, item_id NULL    (one customer, all products)
--   item          - customer_id NULL, item_id set     (all customers, one product)
--   customer_item - customer_id set, item_id set      (one customer, one product)
--
-- discount_scope and discount_value_type are plain VARCHAR + CHECK enums, not common_masters rows -
-- they are fixed, non-extensible modes, exactly like items.gst_rate_type's 'flat'/'slab' pair
-- (migration 043), not a user-managed lookup list.

CREATE TABLE discounts (
  id BIGSERIAL,
  organization_id BIGINT NOT NULL,
  tenant_id BIGINT NOT NULL,
  branch_id BIGINT,
  discount_scope VARCHAR(20) NOT NULL,
  customer_id BIGINT,
  item_id BIGINT,
  discount_code VARCHAR(30) NOT NULL,
  discount_name VARCHAR(150) NOT NULL,
  description VARCHAR(500),
  discount_value_type VARCHAR(20) NOT NULL,
  discount_value NUMERIC(14, 2) NOT NULL,
  currency_code VARCHAR(3),
  effective_from DATE NOT NULL DEFAULT CURRENT_DATE,
  effective_to DATE,
  discount_status VARCHAR(20) NOT NULL DEFAULT 'active',
  remarks VARCHAR(500),
  created_by BIGINT,
  updated_by BIGINT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT pk_discounts PRIMARY KEY (id),
  CONSTRAINT uq_discounts_org_code UNIQUE (organization_id, discount_code),
  CONSTRAINT ck_discounts_scope CHECK (discount_scope IN ('general', 'customer', 'item', 'customer_item')),
  CONSTRAINT ck_discounts_status CHECK (discount_status IN ('active', 'inactive')),
  CONSTRAINT ck_discounts_value_type CHECK (discount_value_type IN ('percentage', 'flat_amount')),
  CONSTRAINT ck_discounts_scope_customer CHECK (
    (discount_scope IN ('customer', 'customer_item')) = (customer_id IS NOT NULL)
  ),
  CONSTRAINT ck_discounts_scope_item CHECK (
    (discount_scope IN ('item', 'customer_item')) = (item_id IS NOT NULL)
  ),
  CONSTRAINT ck_discounts_value CHECK (
    (discount_value_type = 'percentage' AND discount_value >= 0 AND discount_value <= 100 AND currency_code IS NULL)
    OR
    (discount_value_type = 'flat_amount' AND discount_value >= 0 AND currency_code IS NOT NULL)
  ),
  CONSTRAINT ck_discounts_dates CHECK (effective_to IS NULL OR effective_to >= effective_from),
  CONSTRAINT fk_discounts_organization FOREIGN KEY (organization_id) REFERENCES organizations (id) ON DELETE RESTRICT,
  CONSTRAINT fk_discounts_tenant FOREIGN KEY (tenant_id) REFERENCES tenants (id) ON DELETE RESTRICT,
  CONSTRAINT fk_discounts_branch FOREIGN KEY (branch_id) REFERENCES branches (id) ON DELETE RESTRICT,
  CONSTRAINT fk_discounts_customer FOREIGN KEY (customer_id) REFERENCES customers (id) ON DELETE RESTRICT,
  CONSTRAINT fk_discounts_item FOREIGN KEY (item_id) REFERENCES items (id) ON DELETE RESTRICT,
  CONSTRAINT fk_discounts_created_by FOREIGN KEY (created_by) REFERENCES users (id) ON DELETE SET NULL,
  CONSTRAINT fk_discounts_updated_by FOREIGN KEY (updated_by) REFERENCES users (id) ON DELETE SET NULL
);

COMMENT ON TABLE discounts IS 'A reusable pricing-discount definition (general / customer / item / customer+item scoped). Master-data only - no module yet applies these to a real transaction. branch_id is nullable: NULL means available to the whole organization, same "Associated With" pattern as every other module.';
COMMENT ON COLUMN discounts.discount_scope IS 'general = all customers/all products, customer = one customer/all products, item = all customers/one product, customer_item = one customer and one product.';
COMMENT ON COLUMN discounts.currency_code IS 'Only set (and required) when discount_value_type = flat_amount. Free-text ISO 4217 code validated against the CURRENCY common master at the API layer - no FK, matching items.currency_code.';
COMMENT ON COLUMN discounts.effective_to IS 'NULL = open-ended, no declared end date.';

CREATE INDEX idx_discounts_organization_id ON discounts (organization_id);
CREATE INDEX idx_discounts_tenant_id ON discounts (tenant_id);
CREATE INDEX idx_discounts_branch_id ON discounts (branch_id);
CREATE INDEX idx_discounts_customer_id ON discounts (customer_id);
CREATE INDEX idx_discounts_item_id ON discounts (item_id);
CREATE INDEX idx_discounts_discount_scope ON discounts (discount_scope);
CREATE INDEX idx_discounts_discount_status ON discounts (discount_status);

-- "One active discount per combination" - partial unique indexes, one per scope, so historical/
-- inactive rows never block creating a new active one and don't need to be deleted to make room.
CREATE UNIQUE INDEX uq_discounts_general_active ON discounts (organization_id)
  WHERE discount_scope = 'general' AND discount_status = 'active';
CREATE UNIQUE INDEX uq_discounts_customer_active ON discounts (organization_id, customer_id)
  WHERE discount_scope = 'customer' AND discount_status = 'active';
CREATE UNIQUE INDEX uq_discounts_item_active ON discounts (organization_id, item_id)
  WHERE discount_scope = 'item' AND discount_status = 'active';
CREATE UNIQUE INDEX uq_discounts_customer_item_active ON discounts (organization_id, customer_id, item_id)
  WHERE discount_scope = 'customer_item' AND discount_status = 'active';

CREATE OR REPLACE FUNCTION sync_discount_tenant_id()
RETURNS TRIGGER AS $$
BEGIN
  SELECT tenant_id INTO NEW.tenant_id FROM organizations WHERE id = NEW.organization_id;

  IF NEW.tenant_id IS NULL THEN
    RAISE EXCEPTION 'organization % does not exist', NEW.organization_id;
  END IF;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_discounts_sync_tenant
  BEFORE INSERT OR UPDATE OF organization_id ON discounts
  FOR EACH ROW
  EXECUTE FUNCTION sync_discount_tenant_id();
