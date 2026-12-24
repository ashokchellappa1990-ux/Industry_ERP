-- General Settings: per-organization display/formatting defaults (default currency, number
-- format, qty/value decimal places) for every future transaction screen. Distinct from
-- organizations.base_currency_code/number_format/date_format (set once during Organization Setup,
-- migration 015) - this is a live, independently-editable settings row, not part of that wizard.
-- Lazily get-or-created by the backend service, not pre-seeded here.

-- Currency symbols: common_masters already has CURRENCY rows (migration 013) and a metadata JSONB
-- column - reused here rather than adding a new column, exactly like TAX_TYPE's own metadata use.
UPDATE common_masters SET metadata = '{"symbol": "\u20b9"}'::jsonb WHERE master_type = 'CURRENCY' AND master_code = 'INR';
UPDATE common_masters SET metadata = '{"symbol": "AED"}'::jsonb WHERE master_type = 'CURRENCY' AND master_code = 'AED';
UPDATE common_masters SET metadata = '{"symbol": "\u00a3"}'::jsonb WHERE master_type = 'CURRENCY' AND master_code = 'GBP';
UPDATE common_masters SET metadata = '{"symbol": "$"}'::jsonb WHERE master_type = 'CURRENCY' AND master_code = 'USD';

CREATE TABLE general_settings (
  id BIGSERIAL,
  organization_id BIGINT NOT NULL,
  tenant_id BIGINT NOT NULL,
  default_currency_master_id BIGINT NOT NULL,
  number_format_id BIGINT NOT NULL,
  qty_decimal_places SMALLINT NOT NULL DEFAULT 2,
  value_decimal_places SMALLINT NOT NULL DEFAULT 2,
  created_by BIGINT,
  updated_by BIGINT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT pk_general_settings PRIMARY KEY (id),
  CONSTRAINT uq_general_settings_organization UNIQUE (organization_id),
  CONSTRAINT ck_general_settings_qty_decimals CHECK (qty_decimal_places BETWEEN 0 AND 6),
  CONSTRAINT ck_general_settings_value_decimals CHECK (value_decimal_places BETWEEN 0 AND 6),
  CONSTRAINT fk_general_settings_organization FOREIGN KEY (organization_id) REFERENCES organizations (id) ON DELETE RESTRICT,
  CONSTRAINT fk_general_settings_tenant FOREIGN KEY (tenant_id) REFERENCES tenants (id) ON DELETE RESTRICT,
  CONSTRAINT fk_general_settings_currency FOREIGN KEY (default_currency_master_id) REFERENCES common_masters (id) ON DELETE RESTRICT,
  CONSTRAINT fk_general_settings_number_format FOREIGN KEY (number_format_id) REFERENCES common_masters (id) ON DELETE RESTRICT,
  CONSTRAINT fk_general_settings_created_by FOREIGN KEY (created_by) REFERENCES users (id) ON DELETE SET NULL,
  CONSTRAINT fk_general_settings_updated_by FOREIGN KEY (updated_by) REFERENCES users (id) ON DELETE SET NULL
);

COMMENT ON TABLE general_settings IS 'One row per organization - its live default currency/number-format/decimal-place display preferences, used as the default for every future transaction screen (e.g. Vehicle Gate Entry). Lazily get-or-created by general-settings.service.ts, not part of the Organization Setup wizard.';
COMMENT ON COLUMN general_settings.default_currency_master_id IS 'References common_masters where master_type = CURRENCY (same table Vehicle Master already uses for vehicle_type_id/body_type_id/fuel_type_id) - no dedicated Currency Master table.';
COMMENT ON COLUMN general_settings.number_format_id IS 'References common_masters where master_type = NUMBER_FORMAT (EN_IN/EN_US/DE_DE, migration 013) - a real FK, unlike organizations.number_format which stores the free-text code.';

CREATE INDEX idx_general_settings_organization_id ON general_settings (organization_id);
CREATE INDEX idx_general_settings_tenant_id ON general_settings (tenant_id);
CREATE INDEX idx_general_settings_currency ON general_settings (default_currency_master_id);

CREATE OR REPLACE FUNCTION sync_general_settings_tenant_id()
RETURNS TRIGGER AS $$
BEGIN
  SELECT tenant_id INTO NEW.tenant_id FROM organizations WHERE id = NEW.organization_id;

  IF NEW.tenant_id IS NULL THEN
    RAISE EXCEPTION 'organization % does not exist', NEW.organization_id;
  END IF;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_general_settings_sync_tenant
  BEFORE INSERT OR UPDATE OF organization_id ON general_settings
  FOR EACH ROW
  EXECUTE FUNCTION sync_general_settings_tenant_id();

INSERT INTO permissions (module_code, module_name, action_code, action_name, display_order) VALUES
  ('GENERAL_SETTINGS', 'General Settings', 'VIEW', 'View', 1),
  ('GENERAL_SETTINGS', 'General Settings', 'EDIT', 'Edit', 2)
ON CONFLICT (module_code, action_code) DO NOTHING;

INSERT INTO role_permissions (role_id, permission_id)
SELECT r.id, p.id
FROM roles r
CROSS JOIN permissions p
WHERE r.role_code = 'ADMIN'
  AND p.module_code = 'GENERAL_SETTINGS'
ON CONFLICT (role_id, permission_id) DO NOTHING;

INSERT INTO role_permissions (role_id, permission_id)
SELECT r.id, p.id
FROM roles r
CROSS JOIN permissions p
WHERE r.role_code = 'MEMBER'
  AND p.module_code = 'GENERAL_SETTINGS'
  AND p.action_code = 'VIEW'
ON CONFLICT (role_id, permission_id) DO NOTHING;
