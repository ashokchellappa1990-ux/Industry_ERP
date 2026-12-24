-- Warehouse Management module: a warehouse belongs to exactly one branch (and transitively one
-- organization/tenant), mirroring how branches belong to organizations. Reuses the existing
-- common_masters table for WAREHOUSE_TYPE and the new shared CAPACITY_UOM category, rather than
-- creating dedicated master tables, per the architecture's "no duplicate master tables" rule.
--
-- CAPACITY_UOM is seeded here (not in the storage_locations migration) because warehouses is the
-- first table to need it; storage_locations (034) reuses the same master category.
--
-- tenant_id is denormalized onto warehouses (not derivable without a join) and trigger-maintained
-- from the selected organization, exactly like branches.tenant_id.

INSERT INTO common_masters (master_type, master_code, master_name, description, display_order) VALUES
    ('WAREHOUSE_TYPE', 'RAW_MATERIAL', 'Raw Material', 'Stores raw materials awaiting production', 1),
    ('WAREHOUSE_TYPE', 'FINISHED_GOODS', 'Finished Goods', 'Stores finished, ready-to-dispatch products', 2),
    ('WAREHOUSE_TYPE', 'GENERAL_STORE', 'General Store', 'General-purpose storage not tied to a specific stage', 3),
    ('WAREHOUSE_TYPE', 'SPARE_PARTS', 'Spare Parts', 'Stores spare parts and maintenance consumables', 4),
    ('WAREHOUSE_TYPE', 'STOCKYARD', 'Stockyard', 'Open-air storage for bulk material', 5),
    ('WAREHOUSE_TYPE', 'DISPATCH', 'Dispatch', 'Staging area for outgoing shipments', 6),
    ('WAREHOUSE_TYPE', 'SCRAP', 'Scrap', 'Stores scrap and rejected material', 7),
    ('WAREHOUSE_TYPE', 'OTHER', 'Other', 'Other warehouse type', 8)
ON CONFLICT (master_type, master_code) DO NOTHING;

INSERT INTO common_masters (master_type, master_code, master_name, description, display_order) VALUES
    ('CAPACITY_UOM', 'MT', 'Metric Ton', 'Metric ton (1000 kg)', 1),
    ('CAPACITY_UOM', 'KG', 'Kilogram', 'Kilogram', 2),
    ('CAPACITY_UOM', 'NOS', 'Numbers', 'Count of discrete units', 3),
    ('CAPACITY_UOM', 'LTR', 'Litre', 'Litre, for liquid volume', 4),
    ('CAPACITY_UOM', 'SQM', 'Square Metre', 'Square metre, for area-based capacity', 5),
    ('CAPACITY_UOM', 'CUM', 'Cubic Metre', 'Cubic metre, for volumetric capacity', 6),
    ('CAPACITY_UOM', 'OTHER', 'Other', 'Other unit of measure', 7)
ON CONFLICT (master_type, master_code) DO NOTHING;

CREATE TABLE warehouses (
  id BIGSERIAL,
  organization_id BIGINT NOT NULL,
  tenant_id BIGINT NOT NULL,
  branch_id BIGINT NOT NULL,
  warehouse_code VARCHAR(30) NOT NULL,
  warehouse_name VARCHAR(150) NOT NULL,
  warehouse_type_id BIGINT NOT NULL,
  warehouse_description VARCHAR(500),
  address_line_1 VARCHAR(150) NOT NULL,
  address_line_2 VARCHAR(150),
  country_code VARCHAR(2) NOT NULL,
  state_id BIGINT NOT NULL,
  district VARCHAR(100),
  city VARCHAR(100) NOT NULL,
  postal_code VARCHAR(20),
  contact_person VARCHAR(150),
  mobile_number VARCHAR(16),
  email VARCHAR(254),
  landline_number VARCHAR(20),
  is_default BOOLEAN NOT NULL DEFAULT FALSE,
  storage_location_tracking_enabled BOOLEAN NOT NULL DEFAULT FALSE,
  allow_multiple_products BOOLEAN NOT NULL DEFAULT TRUE,
  allow_negative_stock BOOLEAN NOT NULL DEFAULT FALSE,
  capacity NUMERIC(14, 3),
  capacity_uom_id BIGINT,
  warehouse_status VARCHAR(20) NOT NULL DEFAULT 'active',
  remarks VARCHAR(500),
  created_by BIGINT,
  updated_by BIGINT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT pk_warehouses PRIMARY KEY (id),
  CONSTRAINT uq_warehouses_branch_code UNIQUE (branch_id, warehouse_code),
  CONSTRAINT ck_warehouses_status CHECK (warehouse_status IN ('active', 'inactive')),
  CONSTRAINT ck_warehouses_capacity CHECK (capacity IS NULL OR capacity >= 0),
  CONSTRAINT fk_warehouses_organization FOREIGN KEY (organization_id) REFERENCES organizations (id) ON DELETE RESTRICT,
  CONSTRAINT fk_warehouses_tenant FOREIGN KEY (tenant_id) REFERENCES tenants (id) ON DELETE RESTRICT,
  CONSTRAINT fk_warehouses_branch FOREIGN KEY (branch_id) REFERENCES branches (id) ON DELETE RESTRICT,
  CONSTRAINT fk_warehouses_type FOREIGN KEY (warehouse_type_id) REFERENCES common_masters (id) ON DELETE RESTRICT,
  CONSTRAINT fk_warehouses_country FOREIGN KEY (country_code) REFERENCES countries (iso2) ON DELETE RESTRICT,
  CONSTRAINT fk_warehouses_state FOREIGN KEY (state_id) REFERENCES common_masters (id) ON DELETE RESTRICT,
  CONSTRAINT fk_warehouses_capacity_uom FOREIGN KEY (capacity_uom_id) REFERENCES common_masters (id) ON DELETE RESTRICT,
  CONSTRAINT fk_warehouses_created_by FOREIGN KEY (created_by) REFERENCES users (id) ON DELETE SET NULL,
  CONSTRAINT fk_warehouses_updated_by FOREIGN KEY (updated_by) REFERENCES users (id) ON DELETE SET NULL
);

COMMENT ON TABLE warehouses IS 'Warehouses under a branch. tenant_id is denormalized and trigger-maintained from organization_id, exactly like branches.tenant_id. Storage locations (034) may optionally belong to a warehouse, or exist directly under a branch with no warehouse at all.';

CREATE INDEX idx_warehouses_organization_id ON warehouses (organization_id);
CREATE INDEX idx_warehouses_tenant_id ON warehouses (tenant_id);
CREATE INDEX idx_warehouses_branch_id ON warehouses (branch_id);
CREATE INDEX idx_warehouses_type_id ON warehouses (warehouse_type_id);
CREATE INDEX idx_warehouses_country_code ON warehouses (country_code);
CREATE INDEX idx_warehouses_state_id ON warehouses (state_id);
CREATE INDEX idx_warehouses_capacity_uom_id ON warehouses (capacity_uom_id);
CREATE INDEX idx_warehouses_status ON warehouses (warehouse_status);
CREATE UNIQUE INDEX uq_warehouses_branch_default ON warehouses (branch_id) WHERE is_default;

CREATE OR REPLACE FUNCTION sync_warehouse_tenant_id()
RETURNS TRIGGER AS $$
BEGIN
  SELECT tenant_id INTO NEW.tenant_id FROM organizations WHERE id = NEW.organization_id;

  IF NEW.tenant_id IS NULL THEN
    RAISE EXCEPTION 'organization % does not exist', NEW.organization_id;
  END IF;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_warehouses_sync_tenant
  BEFORE INSERT OR UPDATE OF organization_id ON warehouses
  FOR EACH ROW
  EXECUTE FUNCTION sync_warehouse_tenant_id();
