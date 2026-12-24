-- Vehicle Gate Entry: the first transactional (non-master-data) module in the app - records a
-- vehicle physically arriving at the premises, either empty for an outbound Dispatch or already
-- loaded for an inbound RawMaterial receipt. See AGENTS.md rule #8: several things the original
-- feature spec references (Driver Master, Loading Bay Master, Sales Order, Transfer Request,
-- Dispatch Planning, GRN, Vehicle Trip, Weighment, Document Field Settings, Dispatch
-- Configuration) do not exist anywhere in this codebase yet and are intentionally deferred -
-- driver/helper and loading bay are plain free-text columns here, not separate masters; only
-- "Direct Customer Dispatch" is wired for dispatch_type, no Sales Order/Transfer Request linking.
--
-- branch_id is NOT NULL here, unlike every master's nullable "Associated With: Whole
-- Organization" branch_id - a gate event is a real physical occurrence at exactly one branch, it
-- is never organization-wide.
--
-- currency_master_id is a real FK into common_masters (master_type = CURRENCY) - the pattern this
-- milestone establishes for every future transaction table, instead of the older free-text
-- currency_code + API-validation pattern suppliers/customers/items/discounts use.
--
-- application_type exists so a future mobile app can be distinguished from the web app at the
-- data layer without a schema change; the API never trusts this from the client - the web
-- controller hardcodes 'WEB' on every write.

CREATE TABLE gate_entries (
  id BIGSERIAL,
  organization_id BIGINT NOT NULL,
  tenant_id BIGINT NOT NULL,
  branch_id BIGINT NOT NULL,
  entry_type VARCHAR(20) NOT NULL,
  gate_entry_no VARCHAR(40) NOT NULL,
  entry_date_time TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  security_officer VARCHAR(150),
  vehicle_id BIGINT NOT NULL,
  vehicle_type_id BIGINT,
  transport_company_id BIGINT,
  transport_mode VARCHAR(20),
  trailer_number VARCHAR(40),
  container_number VARCHAR(40),
  dispatch_type VARCHAR(30),
  customer_id BIGINT,
  delivery_address VARCHAR(400),
  supplier_id BIGINT,
  driver_name VARCHAR(150),
  driver_mobile VARCHAR(20),
  driver_license_no VARCHAR(30),
  helper_name VARCHAR(150),
  helper_mobile VARCHAR(20),
  vehicle_capacity NUMERIC(10, 2),
  expected_load_weight NUMERIC(10, 2),
  seal_number VARCHAR(40),
  gps_available BOOLEAN NOT NULL DEFAULT FALSE,
  purpose VARCHAR(200),
  expected_exit_time TIMESTAMPTZ,
  loading_bay VARCHAR(100),
  remarks VARCHAR(500),
  currency_master_id BIGINT,
  gate_entry_status VARCHAR(20) NOT NULL,
  application_type VARCHAR(10) NOT NULL DEFAULT 'WEB',
  created_by BIGINT,
  updated_by BIGINT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT pk_gate_entries PRIMARY KEY (id),
  CONSTRAINT uq_gate_entries_org_entry_no UNIQUE (organization_id, gate_entry_no),
  CONSTRAINT ck_gate_entries_entry_type CHECK (entry_type IN ('DISPATCH', 'RAW_MATERIAL')),
  CONSTRAINT ck_gate_entries_status CHECK (gate_entry_status IN ('WAITING', 'INSIDE_FACTORY', 'LOADING', 'COMPLETED', 'EXITED')),
  CONSTRAINT ck_gate_entries_transport_mode CHECK (transport_mode IS NULL OR transport_mode IN ('ROAD', 'RAIL', 'AIR', 'COURIER', 'OWN_VEHICLE', 'THIRD_PARTY')),
  CONSTRAINT ck_gate_entries_dispatch_type CHECK (dispatch_type IS NULL OR dispatch_type IN ('CUSTOMER_DISPATCH', 'STOCK_TRANSFER', 'PURCHASE_RETURN', 'PRODUCTION_TRANSFER', 'JOB_WORK', 'OTHERS')),
  CONSTRAINT ck_gate_entries_application_type CHECK (application_type IN ('WEB', 'MOBILE')),
  CONSTRAINT ck_gate_entries_vehicle_capacity CHECK (vehicle_capacity IS NULL OR vehicle_capacity >= 0),
  CONSTRAINT ck_gate_entries_expected_load_weight CHECK (expected_load_weight IS NULL OR expected_load_weight >= 0),
  CONSTRAINT fk_gate_entries_organization FOREIGN KEY (organization_id) REFERENCES organizations (id) ON DELETE RESTRICT,
  CONSTRAINT fk_gate_entries_tenant FOREIGN KEY (tenant_id) REFERENCES tenants (id) ON DELETE RESTRICT,
  CONSTRAINT fk_gate_entries_branch FOREIGN KEY (branch_id) REFERENCES branches (id) ON DELETE RESTRICT,
  CONSTRAINT fk_gate_entries_vehicle FOREIGN KEY (vehicle_id) REFERENCES vehicles (id) ON DELETE RESTRICT,
  CONSTRAINT fk_gate_entries_vehicle_type FOREIGN KEY (vehicle_type_id) REFERENCES common_masters (id) ON DELETE RESTRICT,
  CONSTRAINT fk_gate_entries_transport_company FOREIGN KEY (transport_company_id) REFERENCES transport_companies (id) ON DELETE RESTRICT,
  CONSTRAINT fk_gate_entries_customer FOREIGN KEY (customer_id) REFERENCES customers (id) ON DELETE RESTRICT,
  CONSTRAINT fk_gate_entries_supplier FOREIGN KEY (supplier_id) REFERENCES suppliers (id) ON DELETE RESTRICT,
  CONSTRAINT fk_gate_entries_currency FOREIGN KEY (currency_master_id) REFERENCES common_masters (id) ON DELETE RESTRICT,
  CONSTRAINT fk_gate_entries_created_by FOREIGN KEY (created_by) REFERENCES users (id) ON DELETE SET NULL,
  CONSTRAINT fk_gate_entries_updated_by FOREIGN KEY (updated_by) REFERENCES users (id) ON DELETE SET NULL
);

COMMENT ON TABLE gate_entries IS 'A vehicle physically arriving at the premises - the first checkpoint in the dispatch (outbound) or raw-material receipt (inbound) flow. branch_id is NOT NULL: a gate event always happens at exactly one physical branch, unlike master data''s nullable "Associated With: Whole Organization" branch_id.';
COMMENT ON COLUMN gate_entries.driver_name IS 'Plain free-text, not a Driver Master FK - that module does not exist yet (AGENTS.md rule #8).';
COMMENT ON COLUMN gate_entries.loading_bay IS 'Plain free-text, not a Loading Bay Master FK - that module does not exist yet (AGENTS.md rule #8).';
COMMENT ON COLUMN gate_entries.dispatch_type IS 'Classification only for v1 - only CUSTOMER_DISPATCH (via customer_id/delivery_address) is actually wired to anything; Sales Order/Transfer Request linking for the other values does not exist yet.';
COMMENT ON COLUMN gate_entries.currency_master_id IS 'References common_masters where master_type = CURRENCY - the pattern this milestone establishes for transaction tables, defaulting from general_settings.default_currency_master_id at creation.';
COMMENT ON COLUMN gate_entries.application_type IS 'WEB today; MOBILE is reserved for a future mobile app. Always set server-side from which API surface handled the request, never trusted from the request body.';

CREATE INDEX idx_gate_entries_organization_id ON gate_entries (organization_id);
CREATE INDEX idx_gate_entries_tenant_id ON gate_entries (tenant_id);
CREATE INDEX idx_gate_entries_branch_id ON gate_entries (branch_id);
CREATE INDEX idx_gate_entries_vehicle_id ON gate_entries (vehicle_id);
CREATE INDEX idx_gate_entries_status ON gate_entries (gate_entry_status);
CREATE INDEX idx_gate_entries_entry_type ON gate_entries (entry_type);
CREATE INDEX idx_gate_entries_customer_id ON gate_entries (customer_id);
CREATE INDEX idx_gate_entries_supplier_id ON gate_entries (supplier_id);
CREATE INDEX idx_gate_entries_transport_company_id ON gate_entries (transport_company_id);
CREATE INDEX idx_gate_entries_org_entry_date ON gate_entries (organization_id, entry_date_time DESC);

CREATE OR REPLACE FUNCTION sync_gate_entry_tenant_id()
RETURNS TRIGGER AS $$
BEGIN
  SELECT tenant_id INTO NEW.tenant_id FROM organizations WHERE id = NEW.organization_id;

  IF NEW.tenant_id IS NULL THEN
    RAISE EXCEPTION 'organization % does not exist', NEW.organization_id;
  END IF;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_gate_entries_sync_tenant
  BEFORE INSERT OR UPDATE OF organization_id ON gate_entries
  FOR EACH ROW
  EXECUTE FUNCTION sync_gate_entry_tenant_id();

-- Item lines - Dispatch entries only in practice (service layer rejects lines on RawMaterial
-- entries); qty/uom are always optional, there is no "Capture Quantity at Gate" config toggle
-- (Dispatch Configuration doesn't exist yet).
CREATE TABLE gate_entry_items (
  id BIGSERIAL,
  gate_entry_id BIGINT NOT NULL,
  item_id BIGINT NOT NULL,
  quantity NUMERIC(14, 3),
  uom_id BIGINT,
  line_order SMALLINT NOT NULL DEFAULT 1,
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT pk_gate_entry_items PRIMARY KEY (id),
  CONSTRAINT ck_gate_entry_items_quantity CHECK (quantity IS NULL OR quantity >= 0),
  CONSTRAINT fk_gate_entry_items_gate_entry FOREIGN KEY (gate_entry_id) REFERENCES gate_entries (id) ON DELETE CASCADE,
  CONSTRAINT fk_gate_entry_items_item FOREIGN KEY (item_id) REFERENCES items (id) ON DELETE RESTRICT,
  CONSTRAINT fk_gate_entry_items_uom FOREIGN KEY (uom_id) REFERENCES common_masters (id) ON DELETE RESTRICT
);

COMMENT ON TABLE gate_entry_items IS 'Item lines for a Dispatch gate entry - name-only is fine (quantity/uom nullable), since for bulk material the real quantity is often only known once the vehicle is weighed (Weighment module does not exist yet).';

CREATE INDEX idx_gate_entry_items_gate_entry_id ON gate_entry_items (gate_entry_id);
CREATE INDEX idx_gate_entry_items_item_id ON gate_entry_items (item_id);

-- Audit trail: every create/update/status-transition on a gate entry is recorded here, in the same
-- transaction as the change it records.
CREATE TABLE gate_entry_audit_log (
  id BIGSERIAL,
  gate_entry_id BIGINT NOT NULL,
  action VARCHAR(30) NOT NULL,
  previous_status VARCHAR(20),
  new_status VARCHAR(20),
  performed_by BIGINT,
  performed_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  remarks VARCHAR(500),
  application_type VARCHAR(10) NOT NULL DEFAULT 'WEB',
  CONSTRAINT pk_gate_entry_audit_log PRIMARY KEY (id),
  CONSTRAINT ck_gate_entry_audit_log_action CHECK (action IN ('CREATED', 'UPDATED', 'MOVE_INSIDE', 'START_LOADING', 'COMPLETE', 'EXIT')),
  CONSTRAINT ck_gate_entry_audit_log_application_type CHECK (application_type IN ('WEB', 'MOBILE')),
  CONSTRAINT fk_gate_entry_audit_log_gate_entry FOREIGN KEY (gate_entry_id) REFERENCES gate_entries (id) ON DELETE CASCADE,
  CONSTRAINT fk_gate_entry_audit_log_performed_by FOREIGN KEY (performed_by) REFERENCES users (id) ON DELETE SET NULL
);

COMMENT ON TABLE gate_entry_audit_log IS 'Activity history for a gate entry - who did what and when (created, updated, each lifecycle transition). Written in the same transaction as the change itself.';

CREATE INDEX idx_gate_entry_audit_log_gate_entry_id ON gate_entry_audit_log (gate_entry_id);
CREATE INDEX idx_gate_entry_audit_log_performed_at ON gate_entry_audit_log (performed_at);

INSERT INTO permissions (module_code, module_name, action_code, action_name, display_order) VALUES
  ('VEHICLE_GATE_ENTRY', 'Vehicle Gate Entry', 'VIEW', 'View', 1),
  ('VEHICLE_GATE_ENTRY', 'Vehicle Gate Entry', 'CREATE', 'Create', 2),
  ('VEHICLE_GATE_ENTRY', 'Vehicle Gate Entry', 'EDIT', 'Edit', 3),
  ('VEHICLE_GATE_ENTRY', 'Vehicle Gate Entry', 'STATUS_TOGGLE', 'Activate/Deactivate', 4)
ON CONFLICT (module_code, action_code) DO NOTHING;

INSERT INTO role_permissions (role_id, permission_id)
SELECT r.id, p.id
FROM roles r
CROSS JOIN permissions p
WHERE r.role_code = 'ADMIN'
  AND p.module_code = 'VEHICLE_GATE_ENTRY'
ON CONFLICT (role_id, permission_id) DO NOTHING;

INSERT INTO role_permissions (role_id, permission_id)
SELECT r.id, p.id
FROM roles r
CROSS JOIN permissions p
WHERE r.role_code = 'MEMBER'
  AND p.module_code = 'VEHICLE_GATE_ENTRY'
  AND p.action_code = 'VIEW'
ON CONFLICT (role_id, permission_id) DO NOTHING;
