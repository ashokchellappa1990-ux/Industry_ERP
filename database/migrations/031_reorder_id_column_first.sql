-- Purely cosmetic follow-up to 030_convert_primary_keys_to_serial.sql: ALTER TABLE ADD COLUMN
-- always appends to the end of a table's physical column order, so the new BIGSERIAL id columns
-- ended up last instead of first. This migration rebuilds every one of those 14 tables with id
-- as the first column, preserving all data, defaults, generated columns, CHECK constraints,
-- comments, sequence ownership, primary/foreign/unique keys, indexes and the membership/tenant
-- sync trigger exactly as they were (dumped from the live schema via pg_dump before writing this
-- file, to guarantee nothing here is written from memory).
--
-- Column order has no functional effect (every query in this codebase names its columns
-- explicitly; nothing relies on SELECT * ordinal position), so this is appearance-only - but
-- since PostgreSQL has no in-place "move column" operation, the only way to achieve it is to
-- rebuild each table: create a replacement with the desired order, copy the data across, drop
-- the original (CASCADE, to clear its dependent constraints/indexes/trigger), rename the
-- replacement into place, then re-add everything that was dropped.
--
-- A sequence that is OWNED BY a column is dropped automatically when that column's table is
-- dropped, even with CASCADE on an unrelated dependency - so every sequence's ownership is
-- detached before its table is dropped, and re-attached to the rebuilt table afterward.

-- ============================================================================
-- application_settings
-- ============================================================================
ALTER SEQUENCE application_settings_id_seq OWNED BY NONE;

CREATE TABLE application_settings_reordered (
  id BIGINT DEFAULT nextval('application_settings_id_seq'::regclass) NOT NULL,
  setting_key VARCHAR(100) NOT NULL,
  setting_value TEXT NOT NULL,
  description VARCHAR(255),
  created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP NOT NULL,
  updated_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP NOT NULL,
  setting_group VARCHAR(50) DEFAULT 'APPLICATION' NOT NULL,
  data_type VARCHAR(20) DEFAULT 'STRING' NOT NULL,
  is_active BOOLEAN DEFAULT TRUE NOT NULL,
  CONSTRAINT ck_application_settings_data_type CHECK (data_type IN ('STRING', 'NUMBER', 'BOOLEAN', 'JSON'))
);

INSERT INTO application_settings_reordered (id, setting_key, setting_value, description, created_at, updated_at, setting_group, data_type, is_active)
SELECT id, setting_key, setting_value, description, created_at, updated_at, setting_group, data_type, is_active FROM application_settings;

DROP TABLE application_settings CASCADE;
ALTER TABLE application_settings_reordered RENAME TO application_settings;
ALTER SEQUENCE application_settings_id_seq OWNED BY application_settings.id;

-- ============================================================================
-- auth_audit_log
-- ============================================================================
ALTER SEQUENCE auth_audit_log_id_seq OWNED BY NONE;

CREATE TABLE auth_audit_log_reordered (
  id BIGINT DEFAULT nextval('auth_audit_log_id_seq'::regclass) NOT NULL,
  user_id BIGINT,
  event_type VARCHAR(50) NOT NULL,
  ip_address VARCHAR(64),
  user_agent TEXT,
  metadata JSONB DEFAULT '{}'::jsonb NOT NULL,
  created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP NOT NULL
);

INSERT INTO auth_audit_log_reordered (id, user_id, event_type, ip_address, user_agent, metadata, created_at)
SELECT id, user_id, event_type, ip_address, user_agent, metadata, created_at FROM auth_audit_log;

DROP TABLE auth_audit_log CASCADE;
ALTER TABLE auth_audit_log_reordered RENAME TO auth_audit_log;
ALTER SEQUENCE auth_audit_log_id_seq OWNED BY auth_audit_log.id;

-- ============================================================================
-- common_masters
-- ============================================================================
ALTER SEQUENCE common_masters_id_seq OWNED BY NONE;

CREATE TABLE common_masters_reordered (
  id BIGINT DEFAULT nextval('common_masters_id_seq'::regclass) NOT NULL,
  parent_id BIGINT,
  master_type VARCHAR(50) NOT NULL,
  master_code VARCHAR(100) NOT NULL,
  master_name VARCHAR(150) NOT NULL,
  description VARCHAR(500),
  country_code VARCHAR(2),
  display_order INTEGER DEFAULT 0 NOT NULL,
  is_default BOOLEAN DEFAULT FALSE NOT NULL,
  is_active BOOLEAN DEFAULT TRUE NOT NULL,
  metadata JSONB,
  created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP NOT NULL,
  updated_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP NOT NULL
);

INSERT INTO common_masters_reordered (id, parent_id, master_type, master_code, master_name, description, country_code, display_order, is_default, is_active, metadata, created_at, updated_at)
SELECT id, parent_id, master_type, master_code, master_name, description, country_code, display_order, is_default, is_active, metadata, created_at, updated_at FROM common_masters;

DROP TABLE common_masters CASCADE;
ALTER TABLE common_masters_reordered RENAME TO common_masters;
ALTER SEQUENCE common_masters_id_seq OWNED BY common_masters.id;

-- ============================================================================
-- countries
-- ============================================================================
ALTER SEQUENCE countries_id_seq OWNED BY NONE;

CREATE TABLE countries_reordered (
  id BIGINT DEFAULT nextval('countries_id_seq'::regclass) NOT NULL,
  iso2 CHAR(2) NOT NULL,
  name VARCHAR(100) NOT NULL,
  dial_code VARCHAR(5) NOT NULL,
  is_active BOOLEAN DEFAULT TRUE NOT NULL,
  created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP NOT NULL,
  updated_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP NOT NULL,
  default_currency_code VARCHAR(3),
  default_timezone VARCHAR(50)
);

INSERT INTO countries_reordered (id, iso2, name, dial_code, is_active, created_at, updated_at, default_currency_code, default_timezone)
SELECT id, iso2, name, dial_code, is_active, created_at, updated_at, default_currency_code, default_timezone FROM countries;

DROP TABLE countries CASCADE;
ALTER TABLE countries_reordered RENAME TO countries;
ALTER SEQUENCE countries_id_seq OWNED BY countries.id;

-- ============================================================================
-- organization_addresses
-- ============================================================================
ALTER SEQUENCE organization_addresses_id_seq OWNED BY NONE;

CREATE TABLE organization_addresses_reordered (
  id BIGINT DEFAULT nextval('organization_addresses_id_seq'::regclass) NOT NULL,
  organization_id BIGINT NOT NULL,
  address_type_id BIGINT NOT NULL,
  state_id BIGINT NOT NULL,
  address_line_1 VARCHAR(150) NOT NULL,
  address_line_2 VARCHAR(150),
  country_code VARCHAR(2) NOT NULL,
  city VARCHAR(100) NOT NULL,
  postal_code VARCHAR(20) NOT NULL,
  landmark VARCHAR(150),
  is_primary BOOLEAN DEFAULT FALSE NOT NULL,
  created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP NOT NULL,
  updated_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP NOT NULL
);

INSERT INTO organization_addresses_reordered (id, organization_id, address_type_id, state_id, address_line_1, address_line_2, country_code, city, postal_code, landmark, is_primary, created_at, updated_at)
SELECT id, organization_id, address_type_id, state_id, address_line_1, address_line_2, country_code, city, postal_code, landmark, is_primary, created_at, updated_at FROM organization_addresses;

DROP TABLE organization_addresses CASCADE;
ALTER TABLE organization_addresses_reordered RENAME TO organization_addresses;
ALTER SEQUENCE organization_addresses_id_seq OWNED BY organization_addresses.id;

-- ============================================================================
-- organization_contacts
-- ============================================================================
ALTER SEQUENCE organization_contacts_id_seq OWNED BY NONE;

CREATE TABLE organization_contacts_reordered (
  id BIGINT DEFAULT nextval('organization_contacts_id_seq'::regclass) NOT NULL,
  organization_id BIGINT NOT NULL,
  contact_person VARCHAR(100) NOT NULL,
  email VARCHAR(255),
  mobile_number VARCHAR(20) NOT NULL,
  created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP NOT NULL,
  updated_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP NOT NULL
);

INSERT INTO organization_contacts_reordered (id, organization_id, contact_person, email, mobile_number, created_at, updated_at)
SELECT id, organization_id, contact_person, email, mobile_number, created_at, updated_at FROM organization_contacts;

DROP TABLE organization_contacts CASCADE;
ALTER TABLE organization_contacts_reordered RENAME TO organization_contacts;
ALTER SEQUENCE organization_contacts_id_seq OWNED BY organization_contacts.id;

-- ============================================================================
-- organization_tax_registrations
-- ============================================================================
ALTER SEQUENCE organization_tax_registrations_id_seq OWNED BY NONE;

CREATE TABLE organization_tax_registrations_reordered (
  id BIGINT DEFAULT nextval('organization_tax_registrations_id_seq'::regclass) NOT NULL,
  organization_id BIGINT NOT NULL,
  tax_type_id BIGINT NOT NULL,
  registration_status_id BIGINT NOT NULL,
  registration_number VARCHAR(100),
  effective_date DATE,
  expiry_date DATE,
  created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP NOT NULL,
  updated_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP NOT NULL,
  CONSTRAINT ck_organization_tax_registrations_dates CHECK (expiry_date IS NULL OR effective_date IS NULL OR expiry_date > effective_date)
);

INSERT INTO organization_tax_registrations_reordered (id, organization_id, tax_type_id, registration_status_id, registration_number, effective_date, expiry_date, created_at, updated_at)
SELECT id, organization_id, tax_type_id, registration_status_id, registration_number, effective_date, expiry_date, created_at, updated_at FROM organization_tax_registrations;

DROP TABLE organization_tax_registrations CASCADE;
ALTER TABLE organization_tax_registrations_reordered RENAME TO organization_tax_registrations;
ALTER SEQUENCE organization_tax_registrations_id_seq OWNED BY organization_tax_registrations.id;

-- ============================================================================
-- organizations
-- ============================================================================
ALTER SEQUENCE organizations_id_seq OWNED BY NONE;

CREATE TABLE organizations_reordered (
  id BIGINT DEFAULT nextval('organizations_id_seq'::regclass) NOT NULL,
  tenant_id BIGINT NOT NULL,
  organization_type_id BIGINT NOT NULL,
  industry_type_id BIGINT NOT NULL,
  organization_code VARCHAR(50) NOT NULL,
  organization_name VARCHAR(255) NOT NULL,
  organization_status VARCHAR(20) DEFAULT 'active' NOT NULL,
  created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP NOT NULL,
  updated_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP NOT NULL,
  display_name VARCHAR(100),
  business_description VARCHAR(500),
  website VARCHAR(255),
  logo_file_name VARCHAR(255),
  logo_mime_type VARCHAR(100),
  logo_size_bytes INTEGER,
  country_code VARCHAR(2) NOT NULL,
  base_currency_code VARCHAR(3) NOT NULL,
  timezone VARCHAR(50) NOT NULL,
  date_format VARCHAR(20) NOT NULL,
  number_format VARCHAR(20) NOT NULL,
  language_code VARCHAR(10) NOT NULL,
  primary_contact_person VARCHAR(100) NOT NULL,
  business_email VARCHAR(255) NOT NULL,
  mobile_number VARCHAR(20) NOT NULL,
  alternate_contact_number VARCHAR(20),
  CONSTRAINT ck_organizations_status CHECK (organization_status IN ('active', 'inactive'))
);

INSERT INTO organizations_reordered (
  id, tenant_id, organization_type_id, industry_type_id, organization_code, organization_name,
  organization_status, created_at, updated_at, display_name, business_description, website,
  logo_file_name, logo_mime_type, logo_size_bytes, country_code, base_currency_code, timezone,
  date_format, number_format, language_code, primary_contact_person, business_email,
  mobile_number, alternate_contact_number
)
SELECT
  id, tenant_id, organization_type_id, industry_type_id, organization_code, organization_name,
  organization_status, created_at, updated_at, display_name, business_description, website,
  logo_file_name, logo_mime_type, logo_size_bytes, country_code, base_currency_code, timezone,
  date_format, number_format, language_code, primary_contact_person, business_email,
  mobile_number, alternate_contact_number
FROM organizations;

DROP TABLE organizations CASCADE;
ALTER TABLE organizations_reordered RENAME TO organizations;
ALTER SEQUENCE organizations_id_seq OWNED BY organizations.id;

-- ============================================================================
-- roles
-- ============================================================================
ALTER SEQUENCE roles_id_seq OWNED BY NONE;

CREATE TABLE roles_reordered (
  id BIGINT DEFAULT nextval('roles_id_seq'::regclass) NOT NULL,
  role_code VARCHAR(50) NOT NULL,
  role_name VARCHAR(100) NOT NULL,
  description VARCHAR(255),
  is_system BOOLEAN DEFAULT FALSE NOT NULL,
  created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP NOT NULL,
  updated_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP NOT NULL
);

INSERT INTO roles_reordered (id, role_code, role_name, description, is_system, created_at, updated_at)
SELECT id, role_code, role_name, description, is_system, created_at, updated_at FROM roles;

DROP TABLE roles CASCADE;
ALTER TABLE roles_reordered RENAME TO roles;
ALTER SEQUENCE roles_id_seq OWNED BY roles.id;

-- ============================================================================
-- tenants
-- ============================================================================
ALTER SEQUENCE tenants_id_seq OWNED BY NONE;

CREATE TABLE tenants_reordered (
  id BIGINT DEFAULT nextval('tenants_id_seq'::regclass) NOT NULL,
  tenant_code VARCHAR(50) NOT NULL,
  tenant_name VARCHAR(255) NOT NULL,
  tenant_status VARCHAR(20) DEFAULT 'active' NOT NULL,
  created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP NOT NULL,
  updated_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP NOT NULL,
  CONSTRAINT ck_tenants_status CHECK (tenant_status IN ('active', 'inactive', 'suspended'))
);

INSERT INTO tenants_reordered (id, tenant_code, tenant_name, tenant_status, created_at, updated_at)
SELECT id, tenant_code, tenant_name, tenant_status, created_at, updated_at FROM tenants;

DROP TABLE tenants CASCADE;
ALTER TABLE tenants_reordered RENAME TO tenants;
ALTER SEQUENCE tenants_id_seq OWNED BY tenants.id;

-- ============================================================================
-- user_credentials
-- ============================================================================
ALTER SEQUENCE user_credentials_id_seq OWNED BY NONE;

CREATE TABLE user_credentials_reordered (
  id BIGINT DEFAULT nextval('user_credentials_id_seq'::regclass) NOT NULL,
  user_id BIGINT NOT NULL,
  password_hash TEXT NOT NULL,
  password_changed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP NOT NULL,
  updated_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP NOT NULL
);

INSERT INTO user_credentials_reordered (id, user_id, password_hash, password_changed_at, created_at, updated_at)
SELECT id, user_id, password_hash, password_changed_at, created_at, updated_at FROM user_credentials;

DROP TABLE user_credentials CASCADE;
ALTER TABLE user_credentials_reordered RENAME TO user_credentials;
ALTER SEQUENCE user_credentials_id_seq OWNED BY user_credentials.id;

-- ============================================================================
-- user_organization_memberships
-- ============================================================================
ALTER SEQUENCE user_organization_memberships_id_seq OWNED BY NONE;

CREATE TABLE user_organization_memberships_reordered (
  id BIGINT DEFAULT nextval('user_organization_memberships_id_seq'::regclass) NOT NULL,
  user_id BIGINT NOT NULL,
  organization_id BIGINT NOT NULL,
  tenant_id BIGINT NOT NULL,
  role_id BIGINT NOT NULL,
  membership_status VARCHAR(20) DEFAULT 'active' NOT NULL,
  joined_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP NOT NULL,
  created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP NOT NULL,
  updated_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP NOT NULL,
  CONSTRAINT ck_user_organization_memberships_status CHECK (membership_status IN ('invited', 'active', 'suspended', 'removed'))
);

INSERT INTO user_organization_memberships_reordered (id, user_id, organization_id, tenant_id, role_id, membership_status, joined_at, created_at, updated_at)
SELECT id, user_id, organization_id, tenant_id, role_id, membership_status, joined_at, created_at, updated_at FROM user_organization_memberships;

DROP TABLE user_organization_memberships CASCADE;
ALTER TABLE user_organization_memberships_reordered RENAME TO user_organization_memberships;
ALTER SEQUENCE user_organization_memberships_id_seq OWNED BY user_organization_memberships.id;

-- ============================================================================
-- user_tenant_memberships
-- ============================================================================
ALTER SEQUENCE user_tenant_memberships_id_seq OWNED BY NONE;

CREATE TABLE user_tenant_memberships_reordered (
  id BIGINT DEFAULT nextval('user_tenant_memberships_id_seq'::regclass) NOT NULL,
  user_id BIGINT NOT NULL,
  tenant_id BIGINT NOT NULL,
  membership_status VARCHAR(20) DEFAULT 'active' NOT NULL,
  joined_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP NOT NULL,
  created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP NOT NULL,
  updated_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP NOT NULL,
  CONSTRAINT ck_user_tenant_memberships_status CHECK (membership_status IN ('invited', 'active', 'suspended', 'removed'))
);

INSERT INTO user_tenant_memberships_reordered (id, user_id, tenant_id, membership_status, joined_at, created_at, updated_at)
SELECT id, user_id, tenant_id, membership_status, joined_at, created_at, updated_at FROM user_tenant_memberships;

DROP TABLE user_tenant_memberships CASCADE;
ALTER TABLE user_tenant_memberships_reordered RENAME TO user_tenant_memberships;
ALTER SEQUENCE user_tenant_memberships_id_seq OWNED BY user_tenant_memberships.id;

-- ============================================================================
-- users
-- ============================================================================
ALTER SEQUENCE users_id_seq OWNED BY NONE;

CREATE TABLE users_reordered (
  id BIGINT DEFAULT nextval('users_id_seq'::regclass) NOT NULL,
  email VARCHAR(255),
  full_name VARCHAR(255) NOT NULL,
  email_verified_at TIMESTAMPTZ,
  failed_login_attempts INTEGER DEFAULT 0 NOT NULL,
  locked_until TIMESTAMPTZ,
  last_login_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP NOT NULL,
  updated_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP NOT NULL,
  username VARCHAR(50) NOT NULL,
  mobile_number VARCHAR(20) NOT NULL,
  username_normalized VARCHAR(50) GENERATED ALWAYS AS (LOWER(TRIM(username))) STORED,
  email_normalized VARCHAR(255) GENERATED ALWAYS AS (LOWER(TRIM(email))) STORED,
  account_status VARCHAR(20) DEFAULT 'pending_verification' NOT NULL,
  CONSTRAINT ck_users_account_status CHECK (account_status IN ('pending_verification', 'active', 'inactive', 'suspended'))
);

INSERT INTO users_reordered (id, email, full_name, email_verified_at, failed_login_attempts, locked_until, last_login_at, created_at, updated_at, username, mobile_number, account_status)
SELECT id, email, full_name, email_verified_at, failed_login_attempts, locked_until, last_login_at, created_at, updated_at, username, mobile_number, account_status FROM users;

DROP TABLE users CASCADE;
ALTER TABLE users_reordered RENAME TO users;
ALTER SEQUENCE users_id_seq OWNED BY users.id;

-- ============================================================================
-- Re-add every primary key, unique constraint and foreign key dropped by the CASCADEs above.
-- Strict ordering is required: every PRIMARY KEY/UNIQUE constraint a FOREIGN KEY references
-- must exist before that FOREIGN KEY is added (including the composite
-- uq_user_tenant_memberships_user_tenant, which fk_user_organization_memberships_tenant_
-- membership depends on) - so all PRIMARY KEYs are added first, then all UNIQUE constraints,
-- then all FOREIGN KEYs.
-- ============================================================================
ALTER TABLE application_settings ADD CONSTRAINT pk_application_settings PRIMARY KEY (id);
ALTER TABLE auth_audit_log ADD CONSTRAINT pk_auth_audit_log PRIMARY KEY (id);
ALTER TABLE common_masters ADD CONSTRAINT pk_common_masters PRIMARY KEY (id);
ALTER TABLE countries ADD CONSTRAINT pk_countries PRIMARY KEY (id);
ALTER TABLE organization_addresses ADD CONSTRAINT pk_organization_addresses PRIMARY KEY (id);
ALTER TABLE organization_contacts ADD CONSTRAINT pk_organization_contacts PRIMARY KEY (id);
ALTER TABLE organization_tax_registrations ADD CONSTRAINT pk_organization_tax_registrations PRIMARY KEY (id);
ALTER TABLE organizations ADD CONSTRAINT pk_organizations PRIMARY KEY (id);
ALTER TABLE roles ADD CONSTRAINT pk_roles PRIMARY KEY (id);
ALTER TABLE tenants ADD CONSTRAINT pk_tenants PRIMARY KEY (id);
ALTER TABLE user_credentials ADD CONSTRAINT pk_user_credentials PRIMARY KEY (id);
ALTER TABLE user_organization_memberships ADD CONSTRAINT pk_user_organization_memberships PRIMARY KEY (id);
ALTER TABLE user_tenant_memberships ADD CONSTRAINT pk_user_tenant_memberships PRIMARY KEY (id);
ALTER TABLE users ADD CONSTRAINT pk_users PRIMARY KEY (id);

ALTER TABLE application_settings ADD CONSTRAINT uq_application_settings_key UNIQUE (setting_key);
ALTER TABLE common_masters ADD CONSTRAINT uq_common_masters_type_code UNIQUE (master_type, master_code);
ALTER TABLE countries ADD CONSTRAINT uq_countries_iso2 UNIQUE (iso2);
ALTER TABLE organization_tax_registrations ADD CONSTRAINT uq_organization_tax_registrations_org_tax_type UNIQUE (organization_id, tax_type_id);
ALTER TABLE organizations ADD CONSTRAINT uq_organizations_tenant_code UNIQUE (tenant_id, organization_code);
ALTER TABLE roles ADD CONSTRAINT uq_roles_role_code UNIQUE (role_code);
ALTER TABLE tenants ADD CONSTRAINT uq_tenants_tenant_code UNIQUE (tenant_code);
ALTER TABLE user_credentials ADD CONSTRAINT uq_user_credentials_user_id UNIQUE (user_id);
ALTER TABLE user_organization_memberships ADD CONSTRAINT uq_user_organization_memberships_user_org UNIQUE (user_id, organization_id);
ALTER TABLE user_tenant_memberships ADD CONSTRAINT uq_user_tenant_memberships_user_tenant UNIQUE (user_id, tenant_id);

ALTER TABLE auth_audit_log ADD CONSTRAINT fk_auth_audit_log_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE SET NULL;
ALTER TABLE common_masters ADD CONSTRAINT fk_common_masters_parent FOREIGN KEY (parent_id) REFERENCES common_masters (id) ON DELETE RESTRICT;
ALTER TABLE common_masters ADD CONSTRAINT fk_common_masters_country FOREIGN KEY (country_code) REFERENCES countries (iso2) ON DELETE RESTRICT;
ALTER TABLE organization_addresses ADD CONSTRAINT fk_organization_addresses_organization FOREIGN KEY (organization_id) REFERENCES organizations (id) ON DELETE CASCADE;
ALTER TABLE organization_addresses ADD CONSTRAINT fk_organization_addresses_address_type FOREIGN KEY (address_type_id) REFERENCES common_masters (id) ON DELETE RESTRICT;
ALTER TABLE organization_addresses ADD CONSTRAINT fk_organization_addresses_state FOREIGN KEY (state_id) REFERENCES common_masters (id) ON DELETE RESTRICT;
ALTER TABLE organization_addresses ADD CONSTRAINT fk_organization_addresses_country FOREIGN KEY (country_code) REFERENCES countries (iso2) ON DELETE RESTRICT;
ALTER TABLE organization_contacts ADD CONSTRAINT fk_organization_contacts_organization FOREIGN KEY (organization_id) REFERENCES organizations (id) ON DELETE CASCADE;
ALTER TABLE organization_tax_registrations ADD CONSTRAINT fk_organization_tax_registrations_organization FOREIGN KEY (organization_id) REFERENCES organizations (id) ON DELETE CASCADE;
ALTER TABLE organization_tax_registrations ADD CONSTRAINT fk_organization_tax_registrations_tax_type FOREIGN KEY (tax_type_id) REFERENCES common_masters (id) ON DELETE RESTRICT;
ALTER TABLE organization_tax_registrations ADD CONSTRAINT fk_organization_tax_registrations_status FOREIGN KEY (registration_status_id) REFERENCES common_masters (id) ON DELETE RESTRICT;
ALTER TABLE organizations ADD CONSTRAINT fk_organizations_tenant FOREIGN KEY (tenant_id) REFERENCES tenants (id) ON DELETE RESTRICT;
ALTER TABLE organizations ADD CONSTRAINT fk_organizations_organization_type FOREIGN KEY (organization_type_id) REFERENCES common_masters (id) ON DELETE RESTRICT;
ALTER TABLE organizations ADD CONSTRAINT fk_organizations_industry_type FOREIGN KEY (industry_type_id) REFERENCES common_masters (id) ON DELETE RESTRICT;
ALTER TABLE organizations ADD CONSTRAINT fk_organizations_country FOREIGN KEY (country_code) REFERENCES countries (iso2) ON DELETE RESTRICT;
ALTER TABLE user_credentials ADD CONSTRAINT fk_user_credentials_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE;
ALTER TABLE user_organization_memberships ADD CONSTRAINT fk_user_organization_memberships_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE;
ALTER TABLE user_organization_memberships ADD CONSTRAINT fk_user_organization_memberships_organization FOREIGN KEY (organization_id) REFERENCES organizations (id) ON DELETE CASCADE;
ALTER TABLE user_organization_memberships ADD CONSTRAINT fk_user_organization_memberships_tenant_membership FOREIGN KEY (user_id, tenant_id) REFERENCES user_tenant_memberships (user_id, tenant_id) ON DELETE RESTRICT;
ALTER TABLE user_organization_memberships ADD CONSTRAINT fk_user_organization_memberships_role FOREIGN KEY (role_id) REFERENCES roles (id);
ALTER TABLE user_tenant_memberships ADD CONSTRAINT fk_user_tenant_memberships_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE;
ALTER TABLE user_tenant_memberships ADD CONSTRAINT fk_user_tenant_memberships_tenant FOREIGN KEY (tenant_id) REFERENCES tenants (id) ON DELETE RESTRICT;

-- ============================================================================
-- Re-create every index dropped by the CASCADEs above (uq_users_* and the three plain
-- indexes that don't touch id/fk columns were never dropped, since they survive a table
-- rebuild only when the table itself isn't recreated - here the whole table was recreated,
-- so all of them need re-adding).
-- ============================================================================
CREATE INDEX idx_application_settings_group_active ON application_settings (setting_group, is_active);

CREATE INDEX idx_auth_audit_log_user_id ON auth_audit_log (user_id);
CREATE INDEX idx_auth_audit_log_event_type ON auth_audit_log (event_type);
CREATE INDEX idx_auth_audit_log_created_at ON auth_audit_log (created_at);

CREATE INDEX idx_common_masters_parent_id ON common_masters (parent_id);
CREATE INDEX idx_common_masters_country_code ON common_masters (country_code);
CREATE INDEX idx_common_masters_type_active_order ON common_masters (master_type, is_active, display_order);

CREATE INDEX idx_organization_addresses_organization_id ON organization_addresses (organization_id);
CREATE INDEX idx_organization_addresses_state_id ON organization_addresses (state_id);
CREATE UNIQUE INDEX uq_organization_addresses_org_primary ON organization_addresses (organization_id) WHERE is_primary;

CREATE INDEX idx_organization_contacts_organization_id ON organization_contacts (organization_id);

CREATE INDEX idx_organization_tax_registrations_organization_id ON organization_tax_registrations (organization_id);

CREATE INDEX idx_organizations_tenant_id ON organizations (tenant_id);
CREATE INDEX idx_organizations_organization_type_id ON organizations (organization_type_id);
CREATE INDEX idx_organizations_industry_type_id ON organizations (industry_type_id);
CREATE INDEX idx_organizations_country_code ON organizations (country_code);

CREATE INDEX idx_user_organization_memberships_organization_id ON user_organization_memberships (organization_id);
CREATE INDEX idx_user_organization_memberships_tenant_id ON user_organization_memberships (tenant_id);
CREATE INDEX idx_user_organization_memberships_role_id ON user_organization_memberships (role_id);

CREATE INDEX idx_user_tenant_memberships_tenant_id ON user_tenant_memberships (tenant_id);

CREATE UNIQUE INDEX uq_users_username_normalized ON users (username_normalized);
CREATE UNIQUE INDEX uq_users_email_normalized ON users (email_normalized);
CREATE UNIQUE INDEX uq_users_mobile_number ON users (mobile_number);

-- ============================================================================
-- Re-create the membership/tenant consistency trigger (dropped along with
-- user_organization_memberships).
-- ============================================================================
DROP TRIGGER IF EXISTS trg_user_organization_memberships_sync_tenant ON user_organization_memberships;

CREATE TRIGGER trg_user_organization_memberships_sync_tenant
  BEFORE INSERT OR UPDATE OF organization_id ON user_organization_memberships
  FOR EACH ROW
  EXECUTE FUNCTION sync_user_organization_membership_tenant_id();

-- ============================================================================
-- Re-apply table/column comments lost when each table was dropped and rebuilt.
-- ============================================================================
COMMENT ON TABLE application_settings IS 'Platform-wide key/value configuration (application identity, developer/copyright attribution, theme colours), grouped by setting_group. Not tenant-scoped. Read-only from the application''s own APIs - there is no endpoint to modify these at runtime.';

COMMENT ON TABLE auth_audit_log IS 'Authentication and security event history: login success/failure, lockouts, logout, session events.';

COMMENT ON TABLE common_masters IS 'Generic master data for configuration-driven dropdowns. See documentation/database/DATABASE_STANDARDS.md for the master_type catalogue. Country reference data lives in the dedicated `countries` table, not here.';

COMMENT ON TABLE countries IS 'Country master list (ISO 3166-1 alpha-2 + international dial code). Loaded by the frontend to populate country-code selection; not tenant-scoped.';
COMMENT ON COLUMN countries.default_currency_code IS 'ISO 4217 code suggested as the default organization currency for this country; nullable - not every country has one configured yet.';
COMMENT ON COLUMN countries.default_timezone IS 'IANA time zone identifier suggested as the default for this country; nullable for the same reason.';

COMMENT ON TABLE organization_addresses IS 'Addresses held by an organization. Only one row per organization may have is_primary = true, enforced by uq_organization_addresses_org_primary.';

COMMENT ON TABLE organization_contacts IS 'Additional contacts recorded for an organization, beyond its mandatory primary contact stored on organizations itself.';

COMMENT ON TABLE organization_tax_registrations IS 'Tax registrations held by an organization, one row per tax type. registration_number is nullable because a tax type with registrationRequired=false in its common_masters metadata may be selected without a registered number yet.';

COMMENT ON TABLE organizations IS 'Individual legal/business organization under a tenant. ON DELETE RESTRICT on tenant_id: a tenant with organizations cannot be deleted without explicit cleanup first.';
COMMENT ON COLUMN organizations.display_name IS 'Defaults to organization_name in the application layer when left blank - not enforced by the database.';

COMMENT ON TABLE roles IS 'Base role table for the future authorization/RBAC module. is_system roles (ADMIN, MEMBER) are seeded by the platform and are not user-editable.';

COMMENT ON TABLE tenants IS 'Top-level customer boundary. Created only by the future organization onboarding process - no tenant rows are created by this migration.';

COMMENT ON TABLE user_credentials IS 'Authentication credentials, separated from user profile data. Argon2id hashes only, never plaintext.';

COMMENT ON TABLE user_organization_memberships IS 'Maps global users to organizations. tenant_id is derived (trigger-maintained) from the organization and is what the fk_user_organization_memberships_tenant_membership composite foreign key uses to guarantee the user already has a tenant membership for that tenant - membership_status itself is not checked by this constraint, only existence; that status gate belongs to the future onboarding service layer.';

COMMENT ON TABLE user_tenant_memberships IS 'Maps global users to tenants. A user may belong to multiple tenants; a tenant may have multiple users.';

COMMENT ON TABLE users IS 'Global user identity. Not scoped to a single tenant: tenant membership is tracked separately once tenant management is introduced.';
COMMENT ON COLUMN users.username_normalized IS 'Generated, always lower(trim(username)) - cannot drift from username. Case-insensitive uniqueness target.';
COMMENT ON COLUMN users.email_normalized IS 'Generated, always lower(trim(email)) - cannot drift from email. Nullable like email; unique index allows multiple NULLs.';
COMMENT ON COLUMN users.account_status IS 'Authoritative account lifecycle status, superseding the legacy is_active boolean (dropped in 010_drop_users_is_active.sql).';
