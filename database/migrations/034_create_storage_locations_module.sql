-- Storage Location Management module.
--
-- Core architectural requirement: a storage location must NOT be mandatorily dependent on a
-- warehouse. warehouse_id is nullable - when NULL, the location belongs directly to a branch
-- (e.g. a crusher plant's stockyard with no separately identified warehouse); when set, the
-- location belongs to that warehouse (e.g. a rack inside a manufacturing plant's finished-goods
-- warehouse). Both scenarios share this one table rather than being modelled as separate tables,
-- so inventory (when built) has a single, unambiguous stock-holding location to reference either
-- way. Location-code uniqueness is therefore scoped by two partial unique indexes rather than one
-- UNIQUE constraint, since the scoping column (branch vs warehouse) differs by case.
--
-- parent_storage_location_id supports optional hierarchy (e.g. a rack inside a yard) without a
-- separate table; cycle prevention beyond direct self-reference is enforced at the service layer,
-- mirroring the branches module's parent-branch ancestor-chain walk.

INSERT INTO common_masters (master_type, master_code, master_name, description, display_order) VALUES
    ('STORAGE_LOCATION_TYPE', 'STOCKYARD', 'Stockyard', 'Open bulk-material stockyard', 1),
    ('STORAGE_LOCATION_TYPE', 'OPEN_YARD', 'Open Yard', 'General open-air storage yard', 2),
    ('STORAGE_LOCATION_TYPE', 'RAW_MATERIAL_AREA', 'Raw Material Area', 'Area for storing raw materials', 3),
    ('STORAGE_LOCATION_TYPE', 'FINISHED_GOODS_AREA', 'Finished Goods Area', 'Area for storing finished goods', 4),
    ('STORAGE_LOCATION_TYPE', 'PRODUCTION_STORAGE', 'Production Storage', 'Work-in-progress / production-line storage', 5),
    ('STORAGE_LOCATION_TYPE', 'DISPATCH_AREA', 'Dispatch Area', 'Staging area for outgoing material', 6),
    ('STORAGE_LOCATION_TYPE', 'BIN', 'Bin', 'A single storage bin', 7),
    ('STORAGE_LOCATION_TYPE', 'RACK', 'Rack', 'A single storage rack', 8),
    ('STORAGE_LOCATION_TYPE', 'GENERAL_STORAGE', 'General Storage', 'General-purpose storage location', 9),
    ('STORAGE_LOCATION_TYPE', 'SCRAP_AREA', 'Scrap Area', 'Area for storing scrap/rejected material', 10),
    ('STORAGE_LOCATION_TYPE', 'OTHER', 'Other', 'Other storage location type', 11)
ON CONFLICT (master_type, master_code) DO NOTHING;

CREATE TABLE storage_locations (
  id BIGSERIAL,
  organization_id BIGINT NOT NULL,
  tenant_id BIGINT NOT NULL,
  branch_id BIGINT NOT NULL,
  warehouse_id BIGINT,
  storage_location_code VARCHAR(30) NOT NULL,
  storage_location_name VARCHAR(150) NOT NULL,
  storage_location_type_id BIGINT NOT NULL,
  description VARCHAR(500),
  parent_storage_location_id BIGINT,
  capacity NUMERIC(14, 3),
  capacity_uom_id BIGINT,
  inventory_tracking_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  allow_multiple_products BOOLEAN NOT NULL DEFAULT TRUE,
  allow_negative_stock BOOLEAN NOT NULL DEFAULT FALSE,
  storage_location_status VARCHAR(20) NOT NULL DEFAULT 'active',
  remarks VARCHAR(500),
  created_by BIGINT,
  updated_by BIGINT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT pk_storage_locations PRIMARY KEY (id),
  CONSTRAINT ck_storage_locations_status CHECK (storage_location_status IN ('active', 'inactive')),
  CONSTRAINT ck_storage_locations_capacity CHECK (capacity IS NULL OR capacity >= 0),
  CONSTRAINT ck_storage_locations_not_own_parent CHECK (parent_storage_location_id IS NULL OR parent_storage_location_id <> id),
  CONSTRAINT fk_storage_locations_organization FOREIGN KEY (organization_id) REFERENCES organizations (id) ON DELETE RESTRICT,
  CONSTRAINT fk_storage_locations_tenant FOREIGN KEY (tenant_id) REFERENCES tenants (id) ON DELETE RESTRICT,
  CONSTRAINT fk_storage_locations_branch FOREIGN KEY (branch_id) REFERENCES branches (id) ON DELETE RESTRICT,
  CONSTRAINT fk_storage_locations_warehouse FOREIGN KEY (warehouse_id) REFERENCES warehouses (id) ON DELETE RESTRICT,
  CONSTRAINT fk_storage_locations_type FOREIGN KEY (storage_location_type_id) REFERENCES common_masters (id) ON DELETE RESTRICT,
  CONSTRAINT fk_storage_locations_parent FOREIGN KEY (parent_storage_location_id) REFERENCES storage_locations (id) ON DELETE RESTRICT,
  CONSTRAINT fk_storage_locations_capacity_uom FOREIGN KEY (capacity_uom_id) REFERENCES common_masters (id) ON DELETE RESTRICT,
  CONSTRAINT fk_storage_locations_created_by FOREIGN KEY (created_by) REFERENCES users (id) ON DELETE SET NULL,
  CONSTRAINT fk_storage_locations_updated_by FOREIGN KEY (updated_by) REFERENCES users (id) ON DELETE SET NULL
);

COMMENT ON TABLE storage_locations IS 'Physical storage locations under a branch, optionally scoped to a warehouse. warehouse_id IS NULL means a direct branch-level location (e.g. a crusher plant stockyard); warehouse_id set means a location inside that warehouse (e.g. a rack). tenant_id is denormalized and trigger-maintained from organization_id.';
COMMENT ON COLUMN storage_locations.warehouse_id IS 'Nullable by design - a storage location must never be forced to belong to a warehouse. NULL = branch-level location.';

CREATE INDEX idx_storage_locations_organization_id ON storage_locations (organization_id);
CREATE INDEX idx_storage_locations_tenant_id ON storage_locations (tenant_id);
CREATE INDEX idx_storage_locations_branch_id ON storage_locations (branch_id);
CREATE INDEX idx_storage_locations_warehouse_id ON storage_locations (warehouse_id);
CREATE INDEX idx_storage_locations_type_id ON storage_locations (storage_location_type_id);
CREATE INDEX idx_storage_locations_parent_id ON storage_locations (parent_storage_location_id);
CREATE INDEX idx_storage_locations_capacity_uom_id ON storage_locations (capacity_uom_id);
CREATE INDEX idx_storage_locations_status ON storage_locations (storage_location_status);

-- Code uniqueness is scoped by parent: branch-level locations (no warehouse) are unique within
-- the branch; warehouse-level locations are unique within the warehouse. The same code string may
-- therefore exist once at branch-level and once under a warehouse in the same branch without
-- conflicting - they are different scopes.
CREATE UNIQUE INDEX uq_storage_locations_branch_code ON storage_locations (branch_id, storage_location_code) WHERE warehouse_id IS NULL;
CREATE UNIQUE INDEX uq_storage_locations_warehouse_code ON storage_locations (warehouse_id, storage_location_code) WHERE warehouse_id IS NOT NULL;

CREATE OR REPLACE FUNCTION sync_storage_location_tenant_id()
RETURNS TRIGGER AS $$
BEGIN
  SELECT tenant_id INTO NEW.tenant_id FROM organizations WHERE id = NEW.organization_id;

  IF NEW.tenant_id IS NULL THEN
    RAISE EXCEPTION 'organization % does not exist', NEW.organization_id;
  END IF;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_storage_locations_sync_tenant
  BEFORE INSERT OR UPDATE OF organization_id ON storage_locations
  FOR EACH ROW
  EXECUTE FUNCTION sync_storage_location_tenant_id();
