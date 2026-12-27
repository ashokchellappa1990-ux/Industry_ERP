-- Supplier PP Config module: per supplier+item Purchase Price ("PP") master, so the GRN create
-- page can resolve a Rate (PP) from this master (date-scoped by effective_from) instead of relying
-- solely on manual entry. Several rows may exist for the same organization/supplier/item
-- combination over time - each with its own effective_from - so the applicable one is "the latest
-- active row whose effective_from is on or before the date in question", not a single current
-- value overwritten in place. That lookup lives in the service layer (GRN calls it as a
-- cross-module read via this module's own service, per AGENTS.md rule 5).

CREATE TABLE supplier_pp_configs (
  id BIGSERIAL,
  organization_id BIGINT NOT NULL,
  tenant_id BIGINT NOT NULL,
  branch_id BIGINT,
  supplier_id BIGINT NOT NULL,
  item_id BIGINT NOT NULL,
  pp_rate NUMERIC(14, 2) NOT NULL,
  effective_from DATE NOT NULL DEFAULT CURRENT_DATE,
  config_status VARCHAR(20) NOT NULL DEFAULT 'active',
  created_by BIGINT,
  updated_by BIGINT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT pk_supplier_pp_configs PRIMARY KEY (id),
  CONSTRAINT uq_supplier_pp_configs_org_supplier_item_effective UNIQUE (organization_id, supplier_id, item_id, effective_from),
  CONSTRAINT ck_supplier_pp_configs_status CHECK (config_status IN ('active', 'inactive')),
  CONSTRAINT ck_supplier_pp_configs_rate CHECK (pp_rate >= 0),
  CONSTRAINT fk_supplier_pp_configs_organization FOREIGN KEY (organization_id) REFERENCES organizations (id) ON DELETE RESTRICT,
  CONSTRAINT fk_supplier_pp_configs_tenant FOREIGN KEY (tenant_id) REFERENCES tenants (id) ON DELETE RESTRICT,
  CONSTRAINT fk_supplier_pp_configs_branch FOREIGN KEY (branch_id) REFERENCES branches (id) ON DELETE RESTRICT,
  CONSTRAINT fk_supplier_pp_configs_supplier FOREIGN KEY (supplier_id) REFERENCES suppliers (id) ON DELETE RESTRICT,
  CONSTRAINT fk_supplier_pp_configs_item FOREIGN KEY (item_id) REFERENCES items (id) ON DELETE RESTRICT,
  CONSTRAINT fk_supplier_pp_configs_created_by FOREIGN KEY (created_by) REFERENCES users (id) ON DELETE SET NULL,
  CONSTRAINT fk_supplier_pp_configs_updated_by FOREIGN KEY (updated_by) REFERENCES users (id) ON DELETE SET NULL
);

COMMENT ON TABLE supplier_pp_configs IS 'Master Purchase Price (PP) rate per supplier+item, effective from a given date. branch_id is nullable: NULL means available to the whole organization, same "Associated With" pattern as every other module - not currently exposed on the add form (kept to its minimum requested fields), so it is always NULL for rows created through that form.';
COMMENT ON COLUMN supplier_pp_configs.pp_rate IS 'Purchase Price for this supplier+item combination, applicable from effective_from onwards (until superseded by a later row for the same supplier+item).';

CREATE INDEX idx_supplier_pp_configs_organization_id ON supplier_pp_configs (organization_id);
CREATE INDEX idx_supplier_pp_configs_tenant_id ON supplier_pp_configs (tenant_id);
CREATE INDEX idx_supplier_pp_configs_branch_id ON supplier_pp_configs (branch_id);
CREATE INDEX idx_supplier_pp_configs_supplier_id ON supplier_pp_configs (supplier_id);
CREATE INDEX idx_supplier_pp_configs_item_id ON supplier_pp_configs (item_id);
CREATE INDEX idx_supplier_pp_configs_config_status ON supplier_pp_configs (config_status);
-- Backs the "applicable rate as of date" lookup: latest active row for a supplier+item on or
-- before a given date.
CREATE INDEX idx_supplier_pp_configs_lookup ON supplier_pp_configs (organization_id, supplier_id, item_id, effective_from DESC);

CREATE OR REPLACE FUNCTION sync_supplier_pp_config_tenant_id()
RETURNS TRIGGER AS $$
BEGIN
  SELECT tenant_id INTO NEW.tenant_id FROM organizations WHERE id = NEW.organization_id;

  IF NEW.tenant_id IS NULL THEN
    RAISE EXCEPTION 'organization % does not exist', NEW.organization_id;
  END IF;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_supplier_pp_configs_sync_tenant
  BEFORE INSERT OR UPDATE OF organization_id ON supplier_pp_configs
  FOR EACH ROW
  EXECUTE FUNCTION sync_supplier_pp_config_tenant_id();

INSERT INTO permissions (module_code, module_name, action_code, action_name, display_order) VALUES
  ('SUPPLIER_PP_CONFIG', 'Supplier PP Config', 'VIEW', 'View', 1),
  ('SUPPLIER_PP_CONFIG', 'Supplier PP Config', 'CREATE', 'Create', 2),
  ('SUPPLIER_PP_CONFIG', 'Supplier PP Config', 'EDIT', 'Edit', 3),
  ('SUPPLIER_PP_CONFIG', 'Supplier PP Config', 'STATUS_TOGGLE', 'Activate/Deactivate', 4)
ON CONFLICT (module_code, action_code) DO NOTHING;

INSERT INTO role_permissions (role_id, permission_id)
SELECT r.id, p.id
FROM roles r
CROSS JOIN permissions p
WHERE r.role_code = 'ADMIN'
  AND p.module_code = 'SUPPLIER_PP_CONFIG'
ON CONFLICT (role_id, permission_id) DO NOTHING;

INSERT INTO role_permissions (role_id, permission_id)
SELECT r.id, p.id
FROM roles r
CROSS JOIN permissions p
WHERE r.role_code = 'MEMBER'
  AND p.module_code = 'SUPPLIER_PP_CONFIG'
  AND p.action_code = 'VIEW'
ON CONFLICT (role_id, permission_id) DO NOTHING;
