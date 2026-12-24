-- Role Management module (Phase 9 - "User, role and permission management" in
-- documentation/architecture/ARCHITECTURE.md §7). Builds on the existing `roles` table (018) and
-- `user_organization_memberships.role_id` (019) - no change needed to the membership table
-- itself, a user's role_id already resolves everything added here.
--
-- `roles.organization_id` is new and nullable: NULL keeps a row a platform-seeded system role
-- (ADMIN, MEMBER - ck_roles_system_scope below forbids ever giving them an organization); NOT
-- NULL marks a new "custom role" an organization admin creates through the Role Master UI,
-- scoped to exactly one organization - the same "Associated With" style scoping every other
-- master in this app uses, except roles are organization-wide (no branch_id - narrower scope
-- wasn't asked for, and role *assignment* branch-scoping is a separate, deferred decision).
--
-- `permissions` is a platform-seeded registry (like common_masters, but its own table since
-- module_code/action_code is a fixed two-column shape, not master-data a user edits) listing
-- every (module, action) pair that exists in the app today. `role_permissions` is the join table
-- a role's checkbox matrix writes to. No action codes beyond what's actually implemented
-- (VIEW/CREATE/EDIT/STATUS_TOGGLE) are seeded - no DELETE/APPROVE/EXPORT rows, since no module
-- has those capabilities yet.

ALTER TABLE roles ADD COLUMN organization_id BIGINT;
ALTER TABLE roles ADD COLUMN tenant_id BIGINT;
ALTER TABLE roles ADD COLUMN role_status VARCHAR(20) NOT NULL DEFAULT 'active';
ALTER TABLE roles ADD COLUMN created_by BIGINT;
ALTER TABLE roles ADD COLUMN updated_by BIGINT;

ALTER TABLE roles ADD CONSTRAINT fk_roles_organization FOREIGN KEY (organization_id) REFERENCES organizations (id) ON DELETE CASCADE;
ALTER TABLE roles ADD CONSTRAINT fk_roles_tenant FOREIGN KEY (tenant_id) REFERENCES tenants (id) ON DELETE RESTRICT;
ALTER TABLE roles ADD CONSTRAINT fk_roles_created_by FOREIGN KEY (created_by) REFERENCES users (id) ON DELETE SET NULL;
ALTER TABLE roles ADD CONSTRAINT fk_roles_updated_by FOREIGN KEY (updated_by) REFERENCES users (id) ON DELETE SET NULL;

ALTER TABLE roles ADD CONSTRAINT ck_roles_status CHECK (role_status IN ('active', 'inactive'));
ALTER TABLE roles ADD CONSTRAINT ck_roles_system_scope CHECK (
  (is_system AND organization_id IS NULL) OR (NOT is_system AND organization_id IS NOT NULL)
);

-- Replace the single global role_code uniqueness with two partial indexes: system role codes
-- (ADMIN, MEMBER) stay globally unique; custom role codes only need to be unique within their own
-- organization, so two different organizations can each have their own "STORE_KEEPER" role.
ALTER TABLE roles DROP CONSTRAINT uq_roles_role_code;
CREATE UNIQUE INDEX uq_roles_system_code ON roles (role_code) WHERE organization_id IS NULL;
CREATE UNIQUE INDEX uq_roles_org_code ON roles (organization_id, role_code) WHERE organization_id IS NOT NULL;

CREATE INDEX idx_roles_organization_id ON roles (organization_id);
CREATE INDEX idx_roles_tenant_id ON roles (tenant_id);

COMMENT ON COLUMN roles.organization_id IS 'NULL for platform system roles (ADMIN, MEMBER). Set for a custom role created by an organization admin through the Role Master UI - scoped to exactly that organization.';
COMMENT ON COLUMN roles.role_status IS 'active/inactive lifecycle for custom roles. System roles stay active and are not user-editable.';

CREATE OR REPLACE FUNCTION sync_role_tenant_id()
RETURNS TRIGGER AS $$
BEGIN
  IF NEW.organization_id IS NULL THEN
    NEW.tenant_id := NULL;
    RETURN NEW;
  END IF;

  SELECT tenant_id INTO NEW.tenant_id FROM organizations WHERE id = NEW.organization_id;

  IF NEW.tenant_id IS NULL THEN
    RAISE EXCEPTION 'organization % does not exist', NEW.organization_id;
  END IF;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_roles_sync_tenant
  BEFORE INSERT OR UPDATE OF organization_id ON roles
  FOR EACH ROW
  EXECUTE FUNCTION sync_role_tenant_id();

-- ============================================================================
-- Permission registry - platform-seeded, not user-editable. One row per (module, action) that
-- actually exists in the app today.
-- ============================================================================
CREATE TABLE permissions (
  id BIGSERIAL,
  module_code VARCHAR(50) NOT NULL,
  module_name VARCHAR(100) NOT NULL,
  action_code VARCHAR(30) NOT NULL,
  action_name VARCHAR(50) NOT NULL,
  display_order INT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT pk_permissions PRIMARY KEY (id),
  CONSTRAINT uq_permissions_module_action UNIQUE (module_code, action_code)
);

COMMENT ON TABLE permissions IS 'Platform-seeded registry of every (module, action) pair that exists in the app today. Not user-editable - a new module/action is added here by migration, same as common_masters seed rows.';

CREATE TABLE role_permissions (
  id BIGSERIAL,
  role_id BIGINT NOT NULL,
  permission_id BIGINT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT pk_role_permissions PRIMARY KEY (id),
  CONSTRAINT uq_role_permissions_role_permission UNIQUE (role_id, permission_id),
  CONSTRAINT fk_role_permissions_role FOREIGN KEY (role_id) REFERENCES roles (id) ON DELETE CASCADE,
  CONSTRAINT fk_role_permissions_permission FOREIGN KEY (permission_id) REFERENCES permissions (id) ON DELETE RESTRICT
);

CREATE INDEX idx_role_permissions_role_id ON role_permissions (role_id);
CREATE INDEX idx_role_permissions_permission_id ON role_permissions (permission_id);

COMMENT ON TABLE role_permissions IS 'What a role can do - one row per (role, permission). Written wholesale (delete+insert) by Role Setup''s permission matrix tab.';

-- ============================================================================
-- Seed the permission registry: 11 modules x 4 actions that exist in the app today.
-- ============================================================================
INSERT INTO permissions (module_code, module_name, action_code, action_name, display_order) VALUES
  ('ORGANIZATION', 'Organization Setup', 'VIEW', 'View', 1),
  ('ORGANIZATION', 'Organization Setup', 'CREATE', 'Create', 2),
  ('ORGANIZATION', 'Organization Setup', 'EDIT', 'Edit', 3),
  ('ORGANIZATION', 'Organization Setup', 'STATUS_TOGGLE', 'Activate/Deactivate', 4),

  ('BRANCH', 'Branch Management', 'VIEW', 'View', 1),
  ('BRANCH', 'Branch Management', 'CREATE', 'Create', 2),
  ('BRANCH', 'Branch Management', 'EDIT', 'Edit', 3),
  ('BRANCH', 'Branch Management', 'STATUS_TOGGLE', 'Activate/Deactivate', 4),

  ('WAREHOUSE', 'Warehouse Management', 'VIEW', 'View', 1),
  ('WAREHOUSE', 'Warehouse Management', 'CREATE', 'Create', 2),
  ('WAREHOUSE', 'Warehouse Management', 'EDIT', 'Edit', 3),
  ('WAREHOUSE', 'Warehouse Management', 'STATUS_TOGGLE', 'Activate/Deactivate', 4),

  ('STORAGE_LOCATION', 'Storage Location Management', 'VIEW', 'View', 1),
  ('STORAGE_LOCATION', 'Storage Location Management', 'CREATE', 'Create', 2),
  ('STORAGE_LOCATION', 'Storage Location Management', 'EDIT', 'Edit', 3),
  ('STORAGE_LOCATION', 'Storage Location Management', 'STATUS_TOGGLE', 'Activate/Deactivate', 4),

  ('SUPPLIER', 'Supplier Master', 'VIEW', 'View', 1),
  ('SUPPLIER', 'Supplier Master', 'CREATE', 'Create', 2),
  ('SUPPLIER', 'Supplier Master', 'EDIT', 'Edit', 3),
  ('SUPPLIER', 'Supplier Master', 'STATUS_TOGGLE', 'Activate/Deactivate', 4),

  ('CUSTOMER', 'Customer Master', 'VIEW', 'View', 1),
  ('CUSTOMER', 'Customer Master', 'CREATE', 'Create', 2),
  ('CUSTOMER', 'Customer Master', 'EDIT', 'Edit', 3),
  ('CUSTOMER', 'Customer Master', 'STATUS_TOGGLE', 'Activate/Deactivate', 4),

  ('ITEM', 'Item Master', 'VIEW', 'View', 1),
  ('ITEM', 'Item Master', 'CREATE', 'Create', 2),
  ('ITEM', 'Item Master', 'EDIT', 'Edit', 3),
  ('ITEM', 'Item Master', 'STATUS_TOGGLE', 'Activate/Deactivate', 4),

  ('DISCOUNT', 'Discount Master', 'VIEW', 'View', 1),
  ('DISCOUNT', 'Discount Master', 'CREATE', 'Create', 2),
  ('DISCOUNT', 'Discount Master', 'EDIT', 'Edit', 3),
  ('DISCOUNT', 'Discount Master', 'STATUS_TOGGLE', 'Activate/Deactivate', 4),

  ('TRANSPORT_COMPANY', 'Transport Company Master', 'VIEW', 'View', 1),
  ('TRANSPORT_COMPANY', 'Transport Company Master', 'CREATE', 'Create', 2),
  ('TRANSPORT_COMPANY', 'Transport Company Master', 'EDIT', 'Edit', 3),
  ('TRANSPORT_COMPANY', 'Transport Company Master', 'STATUS_TOGGLE', 'Activate/Deactivate', 4),

  ('VEHICLE', 'Vehicle Master', 'VIEW', 'View', 1),
  ('VEHICLE', 'Vehicle Master', 'CREATE', 'Create', 2),
  ('VEHICLE', 'Vehicle Master', 'EDIT', 'Edit', 3),
  ('VEHICLE', 'Vehicle Master', 'STATUS_TOGGLE', 'Activate/Deactivate', 4),

  ('ROLE', 'Role Master', 'VIEW', 'View', 1),
  ('ROLE', 'Role Master', 'CREATE', 'Create', 2),
  ('ROLE', 'Role Master', 'EDIT', 'Edit', 3),
  ('ROLE', 'Role Master', 'STATUS_TOGGLE', 'Activate/Deactivate', 4)
ON CONFLICT (module_code, action_code) DO NOTHING;

-- Seed role_permissions for the two existing system roles: ADMIN gets every permission that
-- exists; MEMBER gets VIEW-only on every module except ROLE (a standard member can see master
-- data but cannot manage roles by default).
INSERT INTO role_permissions (role_id, permission_id)
SELECT r.id, p.id
FROM roles r
CROSS JOIN permissions p
WHERE r.role_code = 'ADMIN'
ON CONFLICT (role_id, permission_id) DO NOTHING;

INSERT INTO role_permissions (role_id, permission_id)
SELECT r.id, p.id
FROM roles r
CROSS JOIN permissions p
WHERE r.role_code = 'MEMBER'
  AND p.action_code = 'VIEW'
  AND p.module_code <> 'ROLE'
ON CONFLICT (role_id, permission_id) DO NOTHING;
