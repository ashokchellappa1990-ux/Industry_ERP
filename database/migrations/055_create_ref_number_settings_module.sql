-- Ref Number Settings: per-organization, per-transaction-type auto-numbering configuration
-- (prefix/separator/width/financial-year reset) driving reference-number generation for Vehicle
-- Gate Entry (migration 056) and any future transaction module. Rows are lazily bootstrapped by
-- ref-number-setting.service.ts the first time an organization creates a document of that
-- transaction type, not pre-seeded here.

CREATE TABLE ref_number_settings (
  id BIGSERIAL,
  organization_id BIGINT NOT NULL,
  tenant_id BIGINT NOT NULL,
  transaction_code VARCHAR(40) NOT NULL,
  transaction_name VARCHAR(100) NOT NULL,
  prefix VARCHAR(20) NOT NULL DEFAULT '',
  separator VARCHAR(5) NOT NULL DEFAULT '/',
  include_financial_year BOOLEAN NOT NULL DEFAULT TRUE,
  number_width SMALLINT NOT NULL DEFAULT 6,
  current_financial_year VARCHAR(9),
  next_number INTEGER NOT NULL DEFAULT 1,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_by BIGINT,
  updated_by BIGINT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT pk_ref_number_settings PRIMARY KEY (id),
  CONSTRAINT uq_ref_number_settings_org_transaction UNIQUE (organization_id, transaction_code),
  CONSTRAINT ck_ref_number_settings_number_width CHECK (number_width BETWEEN 1 AND 10),
  CONSTRAINT ck_ref_number_settings_next_number CHECK (next_number >= 1),
  CONSTRAINT fk_ref_number_settings_organization FOREIGN KEY (organization_id) REFERENCES organizations (id) ON DELETE RESTRICT,
  CONSTRAINT fk_ref_number_settings_tenant FOREIGN KEY (tenant_id) REFERENCES tenants (id) ON DELETE RESTRICT,
  CONSTRAINT fk_ref_number_settings_created_by FOREIGN KEY (created_by) REFERENCES users (id) ON DELETE SET NULL,
  CONSTRAINT fk_ref_number_settings_updated_by FOREIGN KEY (updated_by) REFERENCES users (id) ON DELETE SET NULL
);

COMMENT ON TABLE ref_number_settings IS 'One row per (organization, transaction type) - prefix/format configuration for auto-generated reference numbers. Bootstrapped lazily on first use by ref-number-setting.service.ts, not pre-seeded. current_financial_year/next_number are maintained atomically by getNextReferenceNumber() - never edited directly by an admin screen.';
COMMENT ON COLUMN ref_number_settings.transaction_code IS 'Fixed code identifying the transaction type, e.g. VEHICLE_GATE_ENTRY - analogous to permissions.module_code, defined in application code, not user-editable.';
COMMENT ON COLUMN ref_number_settings.current_financial_year IS 'The financial year label (e.g. 2025-2026, April-March convention) next_number was last issued against; a mismatch with the newly-computed current year triggers a reset to 1.';

CREATE INDEX idx_ref_number_settings_organization_id ON ref_number_settings (organization_id);
CREATE INDEX idx_ref_number_settings_tenant_id ON ref_number_settings (tenant_id);

CREATE OR REPLACE FUNCTION sync_ref_number_settings_tenant_id()
RETURNS TRIGGER AS $$
BEGIN
  SELECT tenant_id INTO NEW.tenant_id FROM organizations WHERE id = NEW.organization_id;

  IF NEW.tenant_id IS NULL THEN
    RAISE EXCEPTION 'organization % does not exist', NEW.organization_id;
  END IF;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_ref_number_settings_sync_tenant
  BEFORE INSERT OR UPDATE OF organization_id ON ref_number_settings
  FOR EACH ROW
  EXECUTE FUNCTION sync_ref_number_settings_tenant_id();

INSERT INTO permissions (module_code, module_name, action_code, action_name, display_order) VALUES
  ('REF_NUMBER_SETTING', 'Reference Number Settings', 'VIEW', 'View', 1),
  ('REF_NUMBER_SETTING', 'Reference Number Settings', 'EDIT', 'Edit', 2)
ON CONFLICT (module_code, action_code) DO NOTHING;

INSERT INTO role_permissions (role_id, permission_id)
SELECT r.id, p.id
FROM roles r
CROSS JOIN permissions p
WHERE r.role_code = 'ADMIN'
  AND p.module_code = 'REF_NUMBER_SETTING'
ON CONFLICT (role_id, permission_id) DO NOTHING;

INSERT INTO role_permissions (role_id, permission_id)
SELECT r.id, p.id
FROM roles r
CROSS JOIN permissions p
WHERE r.role_code = 'MEMBER'
  AND p.module_code = 'REF_NUMBER_SETTING'
  AND p.action_code = 'VIEW'
ON CONFLICT (role_id, permission_id) DO NOTHING;
