-- Purchase Config: per-organization purchasing defaults used by the GRN screen. v1 holds the
-- Transit Pass toggle + its per-kg rate (whether the GRN Transit Pass section is shown at all, and
-- the rate used to preview "Transit Pass Value" from the qty the user enters). Lazily
-- get-or-created by the backend service, same convention as general_settings (migration 054).

CREATE TABLE purchase_configs (
  id BIGSERIAL,
  organization_id BIGINT NOT NULL,
  tenant_id BIGINT NOT NULL,
  enable_transit_pass BOOLEAN NOT NULL DEFAULT TRUE,
  transit_pass_rate_per_kg NUMERIC(10, 2) NOT NULL DEFAULT 0,
  created_by BIGINT,
  updated_by BIGINT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT pk_purchase_configs PRIMARY KEY (id),
  CONSTRAINT uq_purchase_configs_organization UNIQUE (organization_id),
  CONSTRAINT ck_purchase_configs_transit_pass_rate CHECK (transit_pass_rate_per_kg >= 0),
  CONSTRAINT fk_purchase_configs_organization FOREIGN KEY (organization_id) REFERENCES organizations (id) ON DELETE RESTRICT,
  CONSTRAINT fk_purchase_configs_tenant FOREIGN KEY (tenant_id) REFERENCES tenants (id) ON DELETE RESTRICT,
  CONSTRAINT fk_purchase_configs_created_by FOREIGN KEY (created_by) REFERENCES users (id) ON DELETE SET NULL,
  CONSTRAINT fk_purchase_configs_updated_by FOREIGN KEY (updated_by) REFERENCES users (id) ON DELETE SET NULL
);

COMMENT ON TABLE purchase_configs IS 'One row per organization - purchasing defaults consumed by the GRN screen (Transit Pass enable flag + its per-kg rate, used to preview "Transit Pass Value" from the qty entered). Lazily get-or-created by purchase-config.service.ts.';
COMMENT ON COLUMN purchase_configs.enable_transit_pass IS 'Whether the Transit Pass section (Ref No/Qty/Value) is shown at all on the GRN screen for this organization.';
COMMENT ON COLUMN purchase_configs.transit_pass_rate_per_kg IS 'Rate used to compute a client-side preview of Transit Pass Value (qty * rate) - the server still recalculates and stores the authoritative GRN figures on save, per AGENTS.md rule 1.';

CREATE INDEX idx_purchase_configs_organization_id ON purchase_configs (organization_id);
CREATE INDEX idx_purchase_configs_tenant_id ON purchase_configs (tenant_id);

CREATE OR REPLACE FUNCTION sync_purchase_configs_tenant_id()
RETURNS TRIGGER AS $$
BEGIN
  SELECT tenant_id INTO NEW.tenant_id FROM organizations WHERE id = NEW.organization_id;

  IF NEW.tenant_id IS NULL THEN
    RAISE EXCEPTION 'organization % does not exist', NEW.organization_id;
  END IF;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_purchase_configs_sync_tenant
  BEFORE INSERT OR UPDATE OF organization_id ON purchase_configs
  FOR EACH ROW
  EXECUTE FUNCTION sync_purchase_configs_tenant_id();

INSERT INTO permissions (module_code, module_name, action_code, action_name, display_order) VALUES
  ('PURCHASE_CONFIG', 'Purchase Config', 'VIEW', 'View', 1),
  ('PURCHASE_CONFIG', 'Purchase Config', 'EDIT', 'Edit', 2)
ON CONFLICT (module_code, action_code) DO NOTHING;

INSERT INTO role_permissions (role_id, permission_id)
SELECT r.id, p.id
FROM roles r
CROSS JOIN permissions p
WHERE r.role_code = 'ADMIN'
  AND p.module_code = 'PURCHASE_CONFIG'
ON CONFLICT (role_id, permission_id) DO NOTHING;

INSERT INTO role_permissions (role_id, permission_id)
SELECT r.id, p.id
FROM roles r
CROSS JOIN permissions p
WHERE r.role_code = 'MEMBER'
  AND p.module_code = 'PURCHASE_CONFIG'
  AND p.action_code = 'VIEW'
ON CONFLICT (role_id, permission_id) DO NOTHING;
