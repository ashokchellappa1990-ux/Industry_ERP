-- Vehicle Master module: master data for every vehicle used in dispatch & gate operations - own
-- fleet, hired, transporter-owned, or a customer/supplier's own vehicle arriving for a
-- transaction. Pure master-data definition only - no Gate Entry/Dispatch module exists yet to
-- consume this (AGENTS.md rule #8).
--
-- owner_type gates form complexity at the Angular layer (a short "Vehicle Details" section for
-- anything other than 'Own', a full profile for 'Own') - the DB itself does not enforce which
-- columns must be filled for a given owner_type, because the feature spec marks every column
-- except vehicle_no as optional regardless of owner_type.
--
-- owner_type is a plain VARCHAR + CHECK enum (fixed, non-extensible modes, exactly like
-- discounts.discount_scope), not a common_masters row.
--
-- vehicle_type/body_type/fuel_type ARE common_masters rows (seed-only, platform-wide lookups,
-- same reasoning as items.item_type_id/items.base_uom_id in migration 042) since, unlike
-- owner_type, they are plain descriptive lookups that don't drive any branching logic and are
-- realistically extensible (a new truck/body/fuel type can be added later without a code change).
--
-- The "history hub" per-row actions described in the feature spec (Assigned Drivers, Maintenance
-- History, Fuel History, Tyre History) are intentionally NOT built here - those hub modules don't
-- exist yet anywhere in this codebase (AGENTS.md rule #8: no table ahead of its own milestone).

INSERT INTO common_masters (master_type, master_code, master_name, description, display_order) VALUES
    ('VEHICLE_TYPE', 'TRUCK_10W', 'Truck 10W', '10-wheeler truck', 1),
    ('VEHICLE_TYPE', 'TRUCK_12W', 'Truck 12W', '12-wheeler truck', 2),
    ('VEHICLE_TYPE', 'TRUCK_16W', 'Truck 16W', '16-wheeler truck', 3),
    ('VEHICLE_TYPE', 'TIPPER_407', 'Tipper 407', 'Tata 407 tipper', 4),
    ('VEHICLE_TYPE', 'TIPPER_3U', 'Tipper 3U', '3-unit tipper', 5),
    ('VEHICLE_TYPE', 'TRACTOR', 'Tractor', 'Tractor (with trailer)', 6),
    ('VEHICLE_TYPE', 'TATA_ACE', 'Tata ACE', 'Tata ACE mini truck', 7),
    ('VEHICLE_TYPE', 'ASHOK_LEYLAND_DOST', 'Ashok Leyland Dost', 'Ashok Leyland Dost mini truck', 8)
ON CONFLICT (master_type, master_code) DO NOTHING;

INSERT INTO common_masters (master_type, master_code, master_name, description, display_order) VALUES
    ('BODY_TYPE', 'OPEN', 'Open', 'Open body', 1),
    ('BODY_TYPE', 'CLOSED_CONTAINER', 'Closed/Container', 'Closed/container body', 2),
    ('BODY_TYPE', 'FLATBED', 'Flatbed', 'Flatbed body', 3),
    ('BODY_TYPE', 'TIPPER', 'Tipper', 'Tipper body', 4),
    ('BODY_TYPE', 'TANKER', 'Tanker', 'Tanker body', 5),
    ('BODY_TYPE', 'TRAILER', 'Trailer', 'Trailer body', 6),
    ('BODY_TYPE', 'OTHER', 'Other', 'Other body type', 7)
ON CONFLICT (master_type, master_code) DO NOTHING;

INSERT INTO common_masters (master_type, master_code, master_name, description, display_order) VALUES
    ('FUEL_TYPE', 'DIESEL', 'Diesel', 'Diesel', 1),
    ('FUEL_TYPE', 'PETROL', 'Petrol', 'Petrol', 2),
    ('FUEL_TYPE', 'CNG', 'CNG', 'Compressed Natural Gas', 3),
    ('FUEL_TYPE', 'ELECTRIC', 'Electric', 'Electric', 4),
    ('FUEL_TYPE', 'LNG', 'LNG', 'Liquefied Natural Gas', 5),
    ('FUEL_TYPE', 'OTHER', 'Other', 'Other fuel type', 6)
ON CONFLICT (master_type, master_code) DO NOTHING;

CREATE TABLE vehicles (
  id BIGSERIAL,
  organization_id BIGINT NOT NULL,
  tenant_id BIGINT NOT NULL,
  branch_id BIGINT,
  owner_type VARCHAR(20) NOT NULL DEFAULT 'Customer',
  vehicle_no VARCHAR(40) NOT NULL,
  vehicle_type_id BIGINT,
  vehicle_category VARCHAR(100),
  make VARCHAR(100),
  model VARCHAR(100),
  manufacturing_year SMALLINT,
  registration_date DATE,
  vehicle_status VARCHAR(20) NOT NULL DEFAULT 'active',
  capacity NUMERIC(10, 2) NOT NULL DEFAULT 0,
  capacity_unit VARCHAR(20),
  number_of_axles SMALLINT,
  body_type_id BIGINT,
  fuel_type_id BIGINT,
  engine_number VARCHAR(50),
  chassis_number VARCHAR(50),
  colour VARCHAR(50),
  transport_company_id BIGINT,
  contract_reference VARCHAR(100),
  effective_from DATE,
  effective_to DATE,
  rfid_tag_no VARCHAR(50),
  gps_device_id VARCHAR(50),
  fastag_id VARCHAR(50),
  registration_no VARCHAR(50),
  registration_valid_upto DATE,
  insurance_no VARCHAR(50),
  insurance_valid_upto DATE,
  fitness_no VARCHAR(50),
  fitness_valid_upto DATE,
  pollution_no VARCHAR(50),
  pollution_valid_upto DATE,
  permit_no VARCHAR(50),
  permit_valid_upto DATE,
  remarks VARCHAR(500),
  created_by BIGINT,
  updated_by BIGINT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT pk_vehicles PRIMARY KEY (id),
  CONSTRAINT uq_vehicles_tenant_vehicle_no UNIQUE (tenant_id, vehicle_no),
  CONSTRAINT ck_vehicles_owner_type CHECK (owner_type IN ('Own', 'Hired', 'Transporter', 'Supplier', 'Contract', 'Customer')),
  CONSTRAINT ck_vehicles_status CHECK (vehicle_status IN ('active', 'inactive')),
  CONSTRAINT ck_vehicles_capacity CHECK (capacity >= 0),
  CONSTRAINT ck_vehicles_manufacturing_year CHECK (manufacturing_year IS NULL OR (manufacturing_year BETWEEN 1950 AND 2100)),
  CONSTRAINT ck_vehicles_dates CHECK (effective_to IS NULL OR effective_from IS NULL OR effective_to >= effective_from),
  CONSTRAINT fk_vehicles_organization FOREIGN KEY (organization_id) REFERENCES organizations (id) ON DELETE RESTRICT,
  CONSTRAINT fk_vehicles_tenant FOREIGN KEY (tenant_id) REFERENCES tenants (id) ON DELETE RESTRICT,
  CONSTRAINT fk_vehicles_branch FOREIGN KEY (branch_id) REFERENCES branches (id) ON DELETE RESTRICT,
  CONSTRAINT fk_vehicles_vehicle_type FOREIGN KEY (vehicle_type_id) REFERENCES common_masters (id) ON DELETE RESTRICT,
  CONSTRAINT fk_vehicles_body_type FOREIGN KEY (body_type_id) REFERENCES common_masters (id) ON DELETE RESTRICT,
  CONSTRAINT fk_vehicles_fuel_type FOREIGN KEY (fuel_type_id) REFERENCES common_masters (id) ON DELETE RESTRICT,
  CONSTRAINT fk_vehicles_transport_company FOREIGN KEY (transport_company_id) REFERENCES transport_companies (id) ON DELETE RESTRICT,
  CONSTRAINT fk_vehicles_created_by FOREIGN KEY (created_by) REFERENCES users (id) ON DELETE SET NULL,
  CONSTRAINT fk_vehicles_updated_by FOREIGN KEY (updated_by) REFERENCES users (id) ON DELETE SET NULL
);

COMMENT ON TABLE vehicles IS 'Every vehicle used in dispatch & gate operations - own fleet, hired, transporter-owned, or a customer/supplier''s own vehicle. branch_id is nullable: NULL means available to the whole organization, same "Associated With" pattern as every other module. owner_type gates which section of the Angular form is shown (short "Vehicle Details" section vs full profile) but is not itself DB-enforced beyond the fixed 6-value CHECK.';
COMMENT ON COLUMN vehicles.vehicle_no IS 'Unique per tenant (not just per organization) - a vehicle moving between an organization''s branches/sister organizations under the same tenant must not be re-registered.';
COMMENT ON COLUMN vehicles.owner_type IS 'Own | Hired | Transporter | Supplier | Contract | Customer. Defaults to Customer, not Own - most vehicles entering via Gate Entry belong to the customer/supplier sending or receiving the load, not the business''s own fleet.';
COMMENT ON COLUMN vehicles.transport_company_id IS 'References transport_companies (migration 046). Optional for every owner_type, not just non-Own, matching the feature spec''s validation rules.';

CREATE INDEX idx_vehicles_organization_id ON vehicles (organization_id);
CREATE INDEX idx_vehicles_tenant_id ON vehicles (tenant_id);
CREATE INDEX idx_vehicles_branch_id ON vehicles (branch_id);
CREATE INDEX idx_vehicles_transport_company_id ON vehicles (transport_company_id);
CREATE INDEX idx_vehicles_status ON vehicles (vehicle_status);
CREATE INDEX idx_vehicles_owner_type ON vehicles (owner_type);

CREATE OR REPLACE FUNCTION sync_vehicle_tenant_id()
RETURNS TRIGGER AS $$
BEGIN
  SELECT tenant_id INTO NEW.tenant_id FROM organizations WHERE id = NEW.organization_id;

  IF NEW.tenant_id IS NULL THEN
    RAISE EXCEPTION 'organization % does not exist', NEW.organization_id;
  END IF;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_vehicles_sync_tenant
  BEFORE INSERT OR UPDATE OF organization_id ON vehicles
  FOR EACH ROW
  EXECUTE FUNCTION sync_vehicle_tenant_id();
