-- First Weighment (pre-loading/pre-unloading) and Second Weighment (post-loading/post-unloading) -
-- the vehicle's two stops on the weighbridge for a gate entry. See AGENTS.md rule #8: the
-- original feature spec references several modules that do not exist anywhere in this codebase
-- yet and are intentionally deferred - GRN, Dispatch Planning (and its estimated-weight tolerance
-- baseline), Purchase/Dispatch Configuration, a Weighbridge master, and live weighbridge hardware
-- integration ("Fetch Weight"). Weighbridge name and Inventory Movement Area are plain free-text
-- here, not master-data FKs. The tolerance/approval columns on second_weighments are kept because
-- the spec's own logic always resolves to "no baseline exists" without Dispatch Planning (never
-- blocks the flow) - they are wired for that always-true branch today and ready for a future
-- Dispatch Planning milestone to populate a real baseline without a schema change.
--
-- Each table enforces "one weighment per gate entry" with a real UNIQUE constraint (the source
-- spec says its own system left this to an application-level check with no DB constraint - this
-- app adds the constraint for genuine data integrity instead of repeating that gap).

CREATE TABLE first_weighments (
  id BIGSERIAL,
  organization_id BIGINT NOT NULL,
  tenant_id BIGINT NOT NULL,
  branch_id BIGINT NOT NULL,
  gate_entry_id BIGINT NOT NULL,
  weighment_no VARCHAR(40) NOT NULL,
  weighbridge VARCHAR(100),
  tare_weight NUMERIC(10, 3),
  gross_weight NUMERIC(10, 3),
  operator VARCHAR(150),
  supplier_slip_net_weight NUMERIC(10, 3),
  weight_slip_ref_number VARCHAR(60),
  inventory_movement_area VARCHAR(100),
  item_id BIGINT,
  remarks VARCHAR(500),
  created_by BIGINT,
  updated_by BIGINT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT pk_first_weighments PRIMARY KEY (id),
  CONSTRAINT uq_first_weighments_gate_entry UNIQUE (gate_entry_id),
  CONSTRAINT ck_first_weighments_tare_weight CHECK (tare_weight IS NULL OR tare_weight >= 0),
  CONSTRAINT ck_first_weighments_gross_weight CHECK (gross_weight IS NULL OR gross_weight >= 0),
  CONSTRAINT ck_first_weighments_supplier_slip_net_weight CHECK (supplier_slip_net_weight IS NULL OR supplier_slip_net_weight >= 0),
  CONSTRAINT ck_first_weighments_has_a_weight CHECK (tare_weight IS NOT NULL OR gross_weight IS NOT NULL),
  CONSTRAINT fk_first_weighments_organization FOREIGN KEY (organization_id) REFERENCES organizations (id) ON DELETE RESTRICT,
  CONSTRAINT fk_first_weighments_tenant FOREIGN KEY (tenant_id) REFERENCES tenants (id) ON DELETE RESTRICT,
  CONSTRAINT fk_first_weighments_branch FOREIGN KEY (branch_id) REFERENCES branches (id) ON DELETE RESTRICT,
  CONSTRAINT fk_first_weighments_gate_entry FOREIGN KEY (gate_entry_id) REFERENCES gate_entries (id) ON DELETE RESTRICT,
  CONSTRAINT fk_first_weighments_item FOREIGN KEY (item_id) REFERENCES items (id) ON DELETE RESTRICT,
  CONSTRAINT fk_first_weighments_created_by FOREIGN KEY (created_by) REFERENCES users (id) ON DELETE SET NULL,
  CONSTRAINT fk_first_weighments_updated_by FOREIGN KEY (updated_by) REFERENCES users (id) ON DELETE SET NULL
);

COMMENT ON TABLE first_weighments IS 'The vehicle''s first weighbridge stop for a gate entry - captures tare (Dispatch, empty vehicle before loading) or gross (RawMaterial, loaded vehicle before unloading). One per gate entry (uq_first_weighments_gate_entry).';
COMMENT ON COLUMN first_weighments.weighbridge IS 'Plain free-text, not a Weighbridge Master FK - that module does not exist yet (AGENTS.md rule #8).';
COMMENT ON COLUMN first_weighments.inventory_movement_area IS 'Plain free-text, recorded for reference only - no GRN module exists yet to consume it (AGENTS.md rule #8).';
COMMENT ON COLUMN first_weighments.item_id IS 'The material noted at weighment time for a RawMaterial entry, recorded for reference only - no GRN module exists yet to carry it forward (AGENTS.md rule #8).';

CREATE INDEX idx_first_weighments_organization_id ON first_weighments (organization_id);
CREATE INDEX idx_first_weighments_tenant_id ON first_weighments (tenant_id);
CREATE INDEX idx_first_weighments_branch_id ON first_weighments (branch_id);
CREATE INDEX idx_first_weighments_item_id ON first_weighments (item_id);

CREATE OR REPLACE FUNCTION sync_first_weighment_tenant_id()
RETURNS TRIGGER AS $$
BEGIN
  SELECT tenant_id INTO NEW.tenant_id FROM organizations WHERE id = NEW.organization_id;

  IF NEW.tenant_id IS NULL THEN
    RAISE EXCEPTION 'organization % does not exist', NEW.organization_id;
  END IF;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_first_weighments_sync_tenant
  BEFORE INSERT OR UPDATE OF organization_id ON first_weighments
  FOR EACH ROW
  EXECUTE FUNCTION sync_first_weighment_tenant_id();

CREATE TABLE second_weighments (
  id BIGSERIAL,
  organization_id BIGINT NOT NULL,
  tenant_id BIGINT NOT NULL,
  branch_id BIGINT NOT NULL,
  gate_entry_id BIGINT NOT NULL,
  weighment_no VARCHAR(40) NOT NULL,
  tare_weight NUMERIC(10, 3),
  gross_weight NUMERIC(10, 3),
  net_weight NUMERIC(10, 3) NOT NULL,
  operator VARCHAR(150),
  tolerance_exceeded BOOLEAN NOT NULL DEFAULT FALSE,
  approval_status VARCHAR(20) NOT NULL DEFAULT 'NOT_REQUIRED',
  remarks VARCHAR(500),
  created_by BIGINT,
  updated_by BIGINT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT pk_second_weighments PRIMARY KEY (id),
  CONSTRAINT uq_second_weighments_gate_entry UNIQUE (gate_entry_id),
  CONSTRAINT ck_second_weighments_tare_weight CHECK (tare_weight IS NULL OR tare_weight >= 0),
  CONSTRAINT ck_second_weighments_gross_weight CHECK (gross_weight IS NULL OR gross_weight >= 0),
  CONSTRAINT ck_second_weighments_net_weight CHECK (net_weight >= 0),
  CONSTRAINT ck_second_weighments_has_a_weight CHECK (tare_weight IS NOT NULL OR gross_weight IS NOT NULL),
  CONSTRAINT ck_second_weighments_approval_status CHECK (approval_status IN ('NOT_REQUIRED', 'PENDING')),
  CONSTRAINT fk_second_weighments_organization FOREIGN KEY (organization_id) REFERENCES organizations (id) ON DELETE RESTRICT,
  CONSTRAINT fk_second_weighments_tenant FOREIGN KEY (tenant_id) REFERENCES tenants (id) ON DELETE RESTRICT,
  CONSTRAINT fk_second_weighments_branch FOREIGN KEY (branch_id) REFERENCES branches (id) ON DELETE RESTRICT,
  CONSTRAINT fk_second_weighments_gate_entry FOREIGN KEY (gate_entry_id) REFERENCES gate_entries (id) ON DELETE RESTRICT,
  CONSTRAINT fk_second_weighments_created_by FOREIGN KEY (created_by) REFERENCES users (id) ON DELETE SET NULL,
  CONSTRAINT fk_second_weighments_updated_by FOREIGN KEY (updated_by) REFERENCES users (id) ON DELETE SET NULL
);

COMMENT ON TABLE second_weighments IS 'The vehicle''s second weighbridge stop for a gate entry - captures gross (Dispatch, after loading) or tare (RawMaterial, after unloading) and the server-computed net weight. One per gate entry (uq_second_weighments_gate_entry).';
COMMENT ON COLUMN second_weighments.net_weight IS 'Always server-computed as |gross - tare|, rounded to 3 decimals - never trusted from client input.';
COMMENT ON COLUMN second_weighments.tolerance_exceeded IS 'Compares net weight against a Dispatch Planning baseline''s estimated weight - that module does not exist yet (AGENTS.md rule #8), so this is always FALSE today; wired for a future milestone to populate without a schema change.';
COMMENT ON COLUMN second_weighments.approval_status IS 'NOT_REQUIRED today (no tolerance baseline exists yet to ever flag PENDING); APPROVED/REJECTED are intentionally not yet in the CHECK constraint - no supervisor-review screen exists to set them (AGENTS.md rule #8).';

CREATE INDEX idx_second_weighments_organization_id ON second_weighments (organization_id);
CREATE INDEX idx_second_weighments_tenant_id ON second_weighments (tenant_id);
CREATE INDEX idx_second_weighments_branch_id ON second_weighments (branch_id);

CREATE OR REPLACE FUNCTION sync_second_weighment_tenant_id()
RETURNS TRIGGER AS $$
BEGIN
  SELECT tenant_id INTO NEW.tenant_id FROM organizations WHERE id = NEW.organization_id;

  IF NEW.tenant_id IS NULL THEN
    RAISE EXCEPTION 'organization % does not exist', NEW.organization_id;
  END IF;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_second_weighments_sync_tenant
  BEFORE INSERT OR UPDATE OF organization_id ON second_weighments
  FOR EACH ROW
  EXECUTE FUNCTION sync_second_weighment_tenant_id();

INSERT INTO permissions (module_code, module_name, action_code, action_name, display_order) VALUES
  ('FIRST_WEIGHMENT', 'First Weighment', 'VIEW', 'View', 1),
  ('FIRST_WEIGHMENT', 'First Weighment', 'CREATE', 'Create', 2),
  ('SECOND_WEIGHMENT', 'Second Weighment', 'VIEW', 'View', 1),
  ('SECOND_WEIGHMENT', 'Second Weighment', 'CREATE', 'Create', 2)
ON CONFLICT (module_code, action_code) DO NOTHING;

INSERT INTO role_permissions (role_id, permission_id)
SELECT r.id, p.id
FROM roles r
CROSS JOIN permissions p
WHERE r.role_code = 'ADMIN'
  AND p.module_code IN ('FIRST_WEIGHMENT', 'SECOND_WEIGHMENT')
ON CONFLICT (role_id, permission_id) DO NOTHING;

INSERT INTO role_permissions (role_id, permission_id)
SELECT r.id, p.id
FROM roles r
CROSS JOIN permissions p
WHERE r.role_code = 'MEMBER'
  AND p.module_code IN ('FIRST_WEIGHMENT', 'SECOND_WEIGHMENT')
  AND p.action_code = 'VIEW'
ON CONFLICT (role_id, permission_id) DO NOTHING;
