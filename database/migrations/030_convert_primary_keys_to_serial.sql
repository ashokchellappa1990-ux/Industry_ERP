-- Architecture deviation from the platform's original "UUID primary keys for platform entities"
-- decision (see documentation/architecture/ARCHITECTURE.md "Known deviations"): every table's
-- primary key (and every foreign key pointing at one) is converted from UUID to a BIGSERIAL
-- integer, at the user's explicit request after being shown the full scope and the
-- security tradeoff (sequential ids are enumerable, unlike UUIDs). Natural keys (countries.iso2,
-- common_masters.master_code, tenants.tenant_code, etc.) and code-valued columns
-- (organizations.country_code, organization_addresses.country_code, common_masters.country_code)
-- are untouched - they were never UUIDs.
--
-- Strategy, in one transaction: (1) add a BIGSERIAL id_new column to every affected table, which
-- Postgres populates for every existing row; (2) add a BIGINT <fk>_new column for every foreign
-- key, populated by joining the old UUID columns (still present) to the new id_new columns;
-- (3) drop every old UUID column with CASCADE, which also drops every constraint/index/trigger
-- that depended on it; (4) rename the _new columns into place; (5) re-apply NOT NULL, primary
-- keys, foreign keys, unique constraints, indexes and the membership-tenant-sync trigger under
-- their original names (giving the one FK that was never explicitly named - role_id - a proper
-- name, consistent with documentation/database/DATABASE_STANDARDS.md).

-- ============================================================================
-- STEP 1: add the new serial id column to every affected table
-- ============================================================================
ALTER TABLE users ADD COLUMN id_new BIGSERIAL;
ALTER TABLE tenants ADD COLUMN id_new BIGSERIAL;
ALTER TABLE roles ADD COLUMN id_new BIGSERIAL;
ALTER TABLE common_masters ADD COLUMN id_new BIGSERIAL;
ALTER TABLE countries ADD COLUMN id_new BIGSERIAL;
ALTER TABLE application_settings ADD COLUMN id_new BIGSERIAL;
ALTER TABLE auth_audit_log ADD COLUMN id_new BIGSERIAL;
ALTER TABLE organizations ADD COLUMN id_new BIGSERIAL;
ALTER TABLE user_credentials ADD COLUMN id_new BIGSERIAL;
ALTER TABLE user_tenant_memberships ADD COLUMN id_new BIGSERIAL;
ALTER TABLE organization_addresses ADD COLUMN id_new BIGSERIAL;
ALTER TABLE organization_tax_registrations ADD COLUMN id_new BIGSERIAL;
ALTER TABLE organization_contacts ADD COLUMN id_new BIGSERIAL;
ALTER TABLE user_organization_memberships ADD COLUMN id_new BIGSERIAL;

-- ============================================================================
-- STEP 2: add + populate a new bigint column for every foreign key, while the old UUID
-- columns on both sides are still present to join on.
-- ============================================================================

-- auth_audit_log.user_id -> users
ALTER TABLE auth_audit_log ADD COLUMN user_id_new BIGINT;
UPDATE auth_audit_log a SET user_id_new = u.id_new FROM users u WHERE u.id = a.user_id;

-- user_credentials.user_id -> users
ALTER TABLE user_credentials ADD COLUMN user_id_new BIGINT;
UPDATE user_credentials uc SET user_id_new = u.id_new FROM users u WHERE u.id = uc.user_id;

-- user_tenant_memberships.{user_id -> users, tenant_id -> tenants}
ALTER TABLE user_tenant_memberships ADD COLUMN user_id_new BIGINT;
ALTER TABLE user_tenant_memberships ADD COLUMN tenant_id_new BIGINT;
UPDATE user_tenant_memberships utm SET user_id_new = u.id_new FROM users u WHERE u.id = utm.user_id;
UPDATE user_tenant_memberships utm SET tenant_id_new = t.id_new FROM tenants t WHERE t.id = utm.tenant_id;

-- organizations.{tenant_id -> tenants, organization_type_id/industry_type_id -> common_masters}
ALTER TABLE organizations ADD COLUMN tenant_id_new BIGINT;
ALTER TABLE organizations ADD COLUMN organization_type_id_new BIGINT;
ALTER TABLE organizations ADD COLUMN industry_type_id_new BIGINT;
UPDATE organizations o SET tenant_id_new = t.id_new FROM tenants t WHERE t.id = o.tenant_id;
UPDATE organizations o SET organization_type_id_new = cm.id_new FROM common_masters cm WHERE cm.id = o.organization_type_id;
UPDATE organizations o SET industry_type_id_new = cm.id_new FROM common_masters cm WHERE cm.id = o.industry_type_id;

-- organization_addresses.{organization_id -> organizations, address_type_id/state_id -> common_masters}
ALTER TABLE organization_addresses ADD COLUMN organization_id_new BIGINT;
ALTER TABLE organization_addresses ADD COLUMN address_type_id_new BIGINT;
ALTER TABLE organization_addresses ADD COLUMN state_id_new BIGINT;
UPDATE organization_addresses oa SET organization_id_new = o.id_new FROM organizations o WHERE o.id = oa.organization_id;
UPDATE organization_addresses oa SET address_type_id_new = cm.id_new FROM common_masters cm WHERE cm.id = oa.address_type_id;
UPDATE organization_addresses oa SET state_id_new = cm.id_new FROM common_masters cm WHERE cm.id = oa.state_id;

-- organization_tax_registrations.{organization_id -> organizations, tax_type_id/registration_status_id -> common_masters}
ALTER TABLE organization_tax_registrations ADD COLUMN organization_id_new BIGINT;
ALTER TABLE organization_tax_registrations ADD COLUMN tax_type_id_new BIGINT;
ALTER TABLE organization_tax_registrations ADD COLUMN registration_status_id_new BIGINT;
UPDATE organization_tax_registrations otr SET organization_id_new = o.id_new FROM organizations o WHERE o.id = otr.organization_id;
UPDATE organization_tax_registrations otr SET tax_type_id_new = cm.id_new FROM common_masters cm WHERE cm.id = otr.tax_type_id;
UPDATE organization_tax_registrations otr SET registration_status_id_new = cm.id_new FROM common_masters cm WHERE cm.id = otr.registration_status_id;

-- organization_contacts.organization_id -> organizations
ALTER TABLE organization_contacts ADD COLUMN organization_id_new BIGINT;
UPDATE organization_contacts oc SET organization_id_new = o.id_new FROM organizations o WHERE o.id = oc.organization_id;

-- user_organization_memberships.{user_id -> users, organization_id -> organizations, tenant_id -> tenants, role_id -> roles}
ALTER TABLE user_organization_memberships ADD COLUMN user_id_new BIGINT;
ALTER TABLE user_organization_memberships ADD COLUMN organization_id_new BIGINT;
ALTER TABLE user_organization_memberships ADD COLUMN tenant_id_new BIGINT;
ALTER TABLE user_organization_memberships ADD COLUMN role_id_new BIGINT;
UPDATE user_organization_memberships uom SET user_id_new = u.id_new FROM users u WHERE u.id = uom.user_id;
UPDATE user_organization_memberships uom SET organization_id_new = o.id_new FROM organizations o WHERE o.id = uom.organization_id;
UPDATE user_organization_memberships uom SET tenant_id_new = t.id_new FROM tenants t WHERE t.id = uom.tenant_id;
UPDATE user_organization_memberships uom SET role_id_new = r.id_new FROM roles r WHERE r.id = uom.role_id;

-- common_masters.parent_id -> common_masters (self-referencing)
ALTER TABLE common_masters ADD COLUMN parent_id_new BIGINT;
UPDATE common_masters cm SET parent_id_new = p.id_new FROM common_masters p WHERE p.id = cm.parent_id;

-- ============================================================================
-- STEP 3: drop every old UUID column. CASCADE removes every dependent primary key, foreign
-- key, unique constraint, index and (for user_organization_memberships) trigger along with it -
-- all of which are re-created from STEP 5 onward.
-- ============================================================================
ALTER TABLE users DROP COLUMN id CASCADE;
ALTER TABLE tenants DROP COLUMN id CASCADE;
ALTER TABLE roles DROP COLUMN id CASCADE;
ALTER TABLE common_masters DROP COLUMN id CASCADE;
ALTER TABLE countries DROP COLUMN id CASCADE;
ALTER TABLE application_settings DROP COLUMN id CASCADE;
ALTER TABLE auth_audit_log DROP COLUMN id CASCADE;
ALTER TABLE organizations DROP COLUMN id CASCADE;
ALTER TABLE user_credentials DROP COLUMN id CASCADE;
ALTER TABLE user_tenant_memberships DROP COLUMN id CASCADE;
ALTER TABLE organization_addresses DROP COLUMN id CASCADE;
ALTER TABLE organization_tax_registrations DROP COLUMN id CASCADE;
ALTER TABLE organization_contacts DROP COLUMN id CASCADE;
ALTER TABLE user_organization_memberships DROP COLUMN id CASCADE;

ALTER TABLE auth_audit_log DROP COLUMN user_id CASCADE;
ALTER TABLE user_credentials DROP COLUMN user_id CASCADE;
ALTER TABLE user_tenant_memberships DROP COLUMN user_id CASCADE;
ALTER TABLE user_tenant_memberships DROP COLUMN tenant_id CASCADE;
ALTER TABLE organizations DROP COLUMN tenant_id CASCADE;
ALTER TABLE organizations DROP COLUMN organization_type_id CASCADE;
ALTER TABLE organizations DROP COLUMN industry_type_id CASCADE;
ALTER TABLE organization_addresses DROP COLUMN organization_id CASCADE;
ALTER TABLE organization_addresses DROP COLUMN address_type_id CASCADE;
ALTER TABLE organization_addresses DROP COLUMN state_id CASCADE;
ALTER TABLE organization_tax_registrations DROP COLUMN organization_id CASCADE;
ALTER TABLE organization_tax_registrations DROP COLUMN tax_type_id CASCADE;
ALTER TABLE organization_tax_registrations DROP COLUMN registration_status_id CASCADE;
ALTER TABLE organization_contacts DROP COLUMN organization_id CASCADE;
ALTER TABLE user_organization_memberships DROP COLUMN user_id CASCADE;
ALTER TABLE user_organization_memberships DROP COLUMN organization_id CASCADE;
ALTER TABLE user_organization_memberships DROP COLUMN tenant_id CASCADE;
ALTER TABLE user_organization_memberships DROP COLUMN role_id CASCADE;
ALTER TABLE common_masters DROP COLUMN parent_id CASCADE;

-- ============================================================================
-- STEP 4: rename every _new column (and its backing sequence) into place.
-- ============================================================================
ALTER TABLE users RENAME COLUMN id_new TO id;
ALTER SEQUENCE users_id_new_seq RENAME TO users_id_seq;

ALTER TABLE tenants RENAME COLUMN id_new TO id;
ALTER SEQUENCE tenants_id_new_seq RENAME TO tenants_id_seq;

ALTER TABLE roles RENAME COLUMN id_new TO id;
ALTER SEQUENCE roles_id_new_seq RENAME TO roles_id_seq;

ALTER TABLE common_masters RENAME COLUMN id_new TO id;
ALTER SEQUENCE common_masters_id_new_seq RENAME TO common_masters_id_seq;
ALTER TABLE common_masters RENAME COLUMN parent_id_new TO parent_id;

ALTER TABLE countries RENAME COLUMN id_new TO id;
ALTER SEQUENCE countries_id_new_seq RENAME TO countries_id_seq;

ALTER TABLE application_settings RENAME COLUMN id_new TO id;
ALTER SEQUENCE application_settings_id_new_seq RENAME TO application_settings_id_seq;

ALTER TABLE auth_audit_log RENAME COLUMN id_new TO id;
ALTER SEQUENCE auth_audit_log_id_new_seq RENAME TO auth_audit_log_id_seq;
ALTER TABLE auth_audit_log RENAME COLUMN user_id_new TO user_id;

ALTER TABLE organizations RENAME COLUMN id_new TO id;
ALTER SEQUENCE organizations_id_new_seq RENAME TO organizations_id_seq;
ALTER TABLE organizations RENAME COLUMN tenant_id_new TO tenant_id;
ALTER TABLE organizations RENAME COLUMN organization_type_id_new TO organization_type_id;
ALTER TABLE organizations RENAME COLUMN industry_type_id_new TO industry_type_id;

ALTER TABLE user_credentials RENAME COLUMN id_new TO id;
ALTER SEQUENCE user_credentials_id_new_seq RENAME TO user_credentials_id_seq;
ALTER TABLE user_credentials RENAME COLUMN user_id_new TO user_id;

ALTER TABLE user_tenant_memberships RENAME COLUMN id_new TO id;
ALTER SEQUENCE user_tenant_memberships_id_new_seq RENAME TO user_tenant_memberships_id_seq;
ALTER TABLE user_tenant_memberships RENAME COLUMN user_id_new TO user_id;
ALTER TABLE user_tenant_memberships RENAME COLUMN tenant_id_new TO tenant_id;

ALTER TABLE organization_addresses RENAME COLUMN id_new TO id;
ALTER SEQUENCE organization_addresses_id_new_seq RENAME TO organization_addresses_id_seq;
ALTER TABLE organization_addresses RENAME COLUMN organization_id_new TO organization_id;
ALTER TABLE organization_addresses RENAME COLUMN address_type_id_new TO address_type_id;
ALTER TABLE organization_addresses RENAME COLUMN state_id_new TO state_id;

ALTER TABLE organization_tax_registrations RENAME COLUMN id_new TO id;
ALTER SEQUENCE organization_tax_registrations_id_new_seq RENAME TO organization_tax_registrations_id_seq;
ALTER TABLE organization_tax_registrations RENAME COLUMN organization_id_new TO organization_id;
ALTER TABLE organization_tax_registrations RENAME COLUMN tax_type_id_new TO tax_type_id;
ALTER TABLE organization_tax_registrations RENAME COLUMN registration_status_id_new TO registration_status_id;

ALTER TABLE organization_contacts RENAME COLUMN id_new TO id;
ALTER SEQUENCE organization_contacts_id_new_seq RENAME TO organization_contacts_id_seq;
ALTER TABLE organization_contacts RENAME COLUMN organization_id_new TO organization_id;

ALTER TABLE user_organization_memberships RENAME COLUMN id_new TO id;
ALTER SEQUENCE user_organization_memberships_id_new_seq RENAME TO user_organization_memberships_id_seq;
ALTER TABLE user_organization_memberships RENAME COLUMN user_id_new TO user_id;
ALTER TABLE user_organization_memberships RENAME COLUMN organization_id_new TO organization_id;
ALTER TABLE user_organization_memberships RENAME COLUMN tenant_id_new TO tenant_id;
ALTER TABLE user_organization_memberships RENAME COLUMN role_id_new TO role_id;

-- ============================================================================
-- STEP 5: restore NOT NULL on every foreign key column that was NOT NULL before
-- (auth_audit_log.user_id and common_masters.parent_id were always nullable, so they're skipped).
-- ============================================================================
ALTER TABLE user_credentials ALTER COLUMN user_id SET NOT NULL;
ALTER TABLE user_tenant_memberships ALTER COLUMN user_id SET NOT NULL;
ALTER TABLE user_tenant_memberships ALTER COLUMN tenant_id SET NOT NULL;
ALTER TABLE organizations ALTER COLUMN tenant_id SET NOT NULL;
ALTER TABLE organizations ALTER COLUMN organization_type_id SET NOT NULL;
ALTER TABLE organizations ALTER COLUMN industry_type_id SET NOT NULL;
ALTER TABLE organization_addresses ALTER COLUMN organization_id SET NOT NULL;
ALTER TABLE organization_addresses ALTER COLUMN address_type_id SET NOT NULL;
ALTER TABLE organization_addresses ALTER COLUMN state_id SET NOT NULL;
ALTER TABLE organization_tax_registrations ALTER COLUMN organization_id SET NOT NULL;
ALTER TABLE organization_tax_registrations ALTER COLUMN tax_type_id SET NOT NULL;
ALTER TABLE organization_tax_registrations ALTER COLUMN registration_status_id SET NOT NULL;
ALTER TABLE organization_contacts ALTER COLUMN organization_id SET NOT NULL;
ALTER TABLE user_organization_memberships ALTER COLUMN user_id SET NOT NULL;
ALTER TABLE user_organization_memberships ALTER COLUMN organization_id SET NOT NULL;
ALTER TABLE user_organization_memberships ALTER COLUMN tenant_id SET NOT NULL;
ALTER TABLE user_organization_memberships ALTER COLUMN role_id SET NOT NULL;

-- ============================================================================
-- STEP 6: re-add primary keys, named per the pk_<table> convention
-- (documentation/database/DATABASE_STANDARDS.md) - the original tables relied on an inline,
-- implicitly-named PRIMARY KEY, so this also brings every one of them in line with that standard.
-- ============================================================================
ALTER TABLE users ADD CONSTRAINT pk_users PRIMARY KEY (id);
ALTER TABLE tenants ADD CONSTRAINT pk_tenants PRIMARY KEY (id);
ALTER TABLE roles ADD CONSTRAINT pk_roles PRIMARY KEY (id);
ALTER TABLE common_masters ADD CONSTRAINT pk_common_masters PRIMARY KEY (id);
ALTER TABLE countries ADD CONSTRAINT pk_countries PRIMARY KEY (id);
ALTER TABLE application_settings ADD CONSTRAINT pk_application_settings PRIMARY KEY (id);
ALTER TABLE auth_audit_log ADD CONSTRAINT pk_auth_audit_log PRIMARY KEY (id);
ALTER TABLE organizations ADD CONSTRAINT pk_organizations PRIMARY KEY (id);
ALTER TABLE user_credentials ADD CONSTRAINT pk_user_credentials PRIMARY KEY (id);
ALTER TABLE user_tenant_memberships ADD CONSTRAINT pk_user_tenant_memberships PRIMARY KEY (id);
ALTER TABLE organization_addresses ADD CONSTRAINT pk_organization_addresses PRIMARY KEY (id);
ALTER TABLE organization_tax_registrations ADD CONSTRAINT pk_organization_tax_registrations PRIMARY KEY (id);
ALTER TABLE organization_contacts ADD CONSTRAINT pk_organization_contacts PRIMARY KEY (id);
ALTER TABLE user_organization_memberships ADD CONSTRAINT pk_user_organization_memberships PRIMARY KEY (id);

-- ============================================================================
-- STEP 7: re-add foreign keys and unique constraints under their original names, with their
-- original ON DELETE behaviour unchanged.
-- ============================================================================
ALTER TABLE auth_audit_log
  ADD CONSTRAINT fk_auth_audit_log_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE SET NULL;

ALTER TABLE user_credentials
  ADD CONSTRAINT fk_user_credentials_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE;
ALTER TABLE user_credentials
  ADD CONSTRAINT uq_user_credentials_user_id UNIQUE (user_id);

ALTER TABLE user_tenant_memberships
  ADD CONSTRAINT fk_user_tenant_memberships_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE;
ALTER TABLE user_tenant_memberships
  ADD CONSTRAINT fk_user_tenant_memberships_tenant FOREIGN KEY (tenant_id) REFERENCES tenants (id) ON DELETE RESTRICT;
ALTER TABLE user_tenant_memberships
  ADD CONSTRAINT uq_user_tenant_memberships_user_tenant UNIQUE (user_id, tenant_id);

ALTER TABLE organizations
  ADD CONSTRAINT fk_organizations_tenant FOREIGN KEY (tenant_id) REFERENCES tenants (id) ON DELETE RESTRICT;
ALTER TABLE organizations
  ADD CONSTRAINT fk_organizations_organization_type FOREIGN KEY (organization_type_id) REFERENCES common_masters (id) ON DELETE RESTRICT;
ALTER TABLE organizations
  ADD CONSTRAINT fk_organizations_industry_type FOREIGN KEY (industry_type_id) REFERENCES common_masters (id) ON DELETE RESTRICT;
ALTER TABLE organizations
  ADD CONSTRAINT uq_organizations_tenant_code UNIQUE (tenant_id, organization_code);

ALTER TABLE common_masters
  ADD CONSTRAINT fk_common_masters_parent FOREIGN KEY (parent_id) REFERENCES common_masters (id) ON DELETE RESTRICT;

ALTER TABLE organization_addresses
  ADD CONSTRAINT fk_organization_addresses_organization FOREIGN KEY (organization_id) REFERENCES organizations (id) ON DELETE CASCADE;
ALTER TABLE organization_addresses
  ADD CONSTRAINT fk_organization_addresses_address_type FOREIGN KEY (address_type_id) REFERENCES common_masters (id) ON DELETE RESTRICT;
ALTER TABLE organization_addresses
  ADD CONSTRAINT fk_organization_addresses_state FOREIGN KEY (state_id) REFERENCES common_masters (id) ON DELETE RESTRICT;

ALTER TABLE organization_tax_registrations
  ADD CONSTRAINT fk_organization_tax_registrations_organization FOREIGN KEY (organization_id) REFERENCES organizations (id) ON DELETE CASCADE;
ALTER TABLE organization_tax_registrations
  ADD CONSTRAINT fk_organization_tax_registrations_tax_type FOREIGN KEY (tax_type_id) REFERENCES common_masters (id) ON DELETE RESTRICT;
ALTER TABLE organization_tax_registrations
  ADD CONSTRAINT fk_organization_tax_registrations_status FOREIGN KEY (registration_status_id) REFERENCES common_masters (id) ON DELETE RESTRICT;
ALTER TABLE organization_tax_registrations
  ADD CONSTRAINT uq_organization_tax_registrations_org_tax_type UNIQUE (organization_id, tax_type_id);

ALTER TABLE organization_contacts
  ADD CONSTRAINT fk_organization_contacts_organization FOREIGN KEY (organization_id) REFERENCES organizations (id) ON DELETE CASCADE;

ALTER TABLE user_organization_memberships
  ADD CONSTRAINT fk_user_organization_memberships_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE;
ALTER TABLE user_organization_memberships
  ADD CONSTRAINT fk_user_organization_memberships_organization FOREIGN KEY (organization_id) REFERENCES organizations (id) ON DELETE CASCADE;
ALTER TABLE user_organization_memberships
  ADD CONSTRAINT fk_user_organization_memberships_tenant_membership
    FOREIGN KEY (user_id, tenant_id) REFERENCES user_tenant_memberships (user_id, tenant_id) ON DELETE RESTRICT;
-- Explicitly named (the original migration 019 relied on an inline, implicitly-named REFERENCES
-- clause) to match the fk_<table>_<reference> convention used everywhere else.
ALTER TABLE user_organization_memberships
  ADD CONSTRAINT fk_user_organization_memberships_role FOREIGN KEY (role_id) REFERENCES roles (id);
ALTER TABLE user_organization_memberships
  ADD CONSTRAINT uq_user_organization_memberships_user_org UNIQUE (user_id, organization_id);

-- ============================================================================
-- STEP 8: re-create every index that was dropped along with its underlying UUID column.
-- ============================================================================
CREATE INDEX idx_auth_audit_log_user_id ON auth_audit_log (user_id);
CREATE INDEX idx_organizations_tenant_id ON organizations (tenant_id);
CREATE INDEX idx_organizations_organization_type_id ON organizations (organization_type_id);
CREATE INDEX idx_organizations_industry_type_id ON organizations (industry_type_id);
CREATE INDEX idx_user_tenant_memberships_tenant_id ON user_tenant_memberships (tenant_id);
CREATE INDEX idx_user_organization_memberships_organization_id ON user_organization_memberships (organization_id);
CREATE INDEX idx_user_organization_memberships_tenant_id ON user_organization_memberships (tenant_id);
CREATE INDEX idx_user_organization_memberships_role_id ON user_organization_memberships (role_id);
CREATE INDEX idx_organization_tax_registrations_organization_id ON organization_tax_registrations (organization_id);
CREATE INDEX idx_organization_addresses_organization_id ON organization_addresses (organization_id);
CREATE INDEX idx_organization_addresses_state_id ON organization_addresses (state_id);
CREATE INDEX idx_organization_contacts_organization_id ON organization_contacts (organization_id);
CREATE INDEX idx_common_masters_parent_id ON common_masters (parent_id);

-- Partial unique index (only one primary address per organization) - unrelated to is_primary's
-- own type, but depended on the now-recreated organization_id column.
CREATE UNIQUE INDEX uq_organization_addresses_org_primary ON organization_addresses (organization_id) WHERE is_primary;

-- ============================================================================
-- STEP 9: re-create the membership/tenant consistency trigger (dropped along with
-- user_organization_memberships.organization_id/tenant_id in STEP 3).
-- ============================================================================
CREATE OR REPLACE FUNCTION sync_user_organization_membership_tenant_id()
RETURNS TRIGGER AS $$
BEGIN
  SELECT tenant_id INTO NEW.tenant_id FROM organizations WHERE id = NEW.organization_id;

  IF NEW.tenant_id IS NULL THEN
    RAISE EXCEPTION 'organization % does not exist', NEW.organization_id;
  END IF;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_user_organization_memberships_sync_tenant ON user_organization_memberships;

CREATE TRIGGER trg_user_organization_memberships_sync_tenant
  BEFORE INSERT OR UPDATE OF organization_id ON user_organization_memberships
  FOR EACH ROW
  EXECUTE FUNCTION sync_user_organization_membership_tenant_id();
