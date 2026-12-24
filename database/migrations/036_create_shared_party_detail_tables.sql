-- Introduces shared addresses/contacts/tax_registrations tables usable by organizations,
-- branches and suppliers alike (one row owned by exactly one of the three), replacing the
-- organization-only child tables and the single inline address/contact/tax columns that
-- branches and suppliers previously had. This lets branches and suppliers capture multiple
-- addresses, multiple contacts and multiple tax registrations (e.g. GST, PAN, TAN together),
-- matching what organizations already supported.
--
-- Known deviation: "owner" is modelled as three nullable foreign keys (organization_id,
-- branch_id, supplier_id) with a CHECK enforcing exactly one is set, rather than a single
-- generic owner_type/owner_id pair - this keeps real FK constraints (and ON DELETE CASCADE)
-- against all three possible parents instead of giving up referential integrity.

CREATE TABLE addresses (
  id BIGSERIAL,
  organization_id BIGINT REFERENCES organizations(id) ON DELETE CASCADE,
  branch_id BIGINT REFERENCES branches(id) ON DELETE CASCADE,
  supplier_id BIGINT REFERENCES suppliers(id) ON DELETE CASCADE,
  tenant_id BIGINT NOT NULL REFERENCES tenants(id) ON DELETE RESTRICT,
  address_type_id BIGINT REFERENCES common_masters(id) ON DELETE RESTRICT,
  address_line_1 VARCHAR(150) NOT NULL,
  address_line_2 VARCHAR(150),
  country_code VARCHAR(2) NOT NULL REFERENCES countries(iso2) ON DELETE RESTRICT,
  state_id BIGINT NOT NULL REFERENCES common_masters(id) ON DELETE RESTRICT,
  district VARCHAR(100),
  city VARCHAR(100) NOT NULL,
  postal_code VARCHAR(20),
  landmark VARCHAR(150),
  latitude NUMERIC(9, 6),
  longitude NUMERIC(9, 6),
  is_primary BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT pk_addresses PRIMARY KEY (id),
  CONSTRAINT ck_addresses_owner CHECK (
    (CASE WHEN organization_id IS NOT NULL THEN 1 ELSE 0 END) +
    (CASE WHEN branch_id IS NOT NULL THEN 1 ELSE 0 END) +
    (CASE WHEN supplier_id IS NOT NULL THEN 1 ELSE 0 END) = 1
  ),
  CONSTRAINT ck_addresses_latitude CHECK (latitude IS NULL OR (latitude >= -90 AND latitude <= 90)),
  CONSTRAINT ck_addresses_longitude CHECK (longitude IS NULL OR (longitude >= -180 AND longitude <= 180))
);

CREATE INDEX idx_addresses_organization_id ON addresses(organization_id);
CREATE INDEX idx_addresses_branch_id ON addresses(branch_id);
CREATE INDEX idx_addresses_supplier_id ON addresses(supplier_id);
CREATE INDEX idx_addresses_tenant_id ON addresses(tenant_id);
CREATE INDEX idx_addresses_state_id ON addresses(state_id);
CREATE INDEX idx_addresses_country_code ON addresses(country_code);
CREATE UNIQUE INDEX uq_addresses_org_primary ON addresses(organization_id) WHERE is_primary AND organization_id IS NOT NULL;
CREATE UNIQUE INDEX uq_addresses_branch_primary ON addresses(branch_id) WHERE is_primary AND branch_id IS NOT NULL;
CREATE UNIQUE INDEX uq_addresses_supplier_primary ON addresses(supplier_id) WHERE is_primary AND supplier_id IS NOT NULL;

CREATE TABLE contacts (
  id BIGSERIAL,
  organization_id BIGINT REFERENCES organizations(id) ON DELETE CASCADE,
  branch_id BIGINT REFERENCES branches(id) ON DELETE CASCADE,
  supplier_id BIGINT REFERENCES suppliers(id) ON DELETE CASCADE,
  tenant_id BIGINT NOT NULL REFERENCES tenants(id) ON DELETE RESTRICT,
  contact_person VARCHAR(150) NOT NULL,
  designation VARCHAR(100),
  mobile_number VARCHAR(20),
  alternate_mobile_number VARCHAR(20),
  email VARCHAR(255),
  landline_number VARCHAR(20),
  is_primary BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT pk_contacts PRIMARY KEY (id),
  CONSTRAINT ck_contacts_owner CHECK (
    (CASE WHEN organization_id IS NOT NULL THEN 1 ELSE 0 END) +
    (CASE WHEN branch_id IS NOT NULL THEN 1 ELSE 0 END) +
    (CASE WHEN supplier_id IS NOT NULL THEN 1 ELSE 0 END) = 1
  )
);

CREATE INDEX idx_contacts_organization_id ON contacts(organization_id);
CREATE INDEX idx_contacts_branch_id ON contacts(branch_id);
CREATE INDEX idx_contacts_supplier_id ON contacts(supplier_id);
CREATE INDEX idx_contacts_tenant_id ON contacts(tenant_id);
CREATE UNIQUE INDEX uq_contacts_org_primary ON contacts(organization_id) WHERE is_primary AND organization_id IS NOT NULL;
CREATE UNIQUE INDEX uq_contacts_branch_primary ON contacts(branch_id) WHERE is_primary AND branch_id IS NOT NULL;
CREATE UNIQUE INDEX uq_contacts_supplier_primary ON contacts(supplier_id) WHERE is_primary AND supplier_id IS NOT NULL;

CREATE TABLE tax_registrations (
  id BIGSERIAL,
  organization_id BIGINT REFERENCES organizations(id) ON DELETE CASCADE,
  branch_id BIGINT REFERENCES branches(id) ON DELETE CASCADE,
  supplier_id BIGINT REFERENCES suppliers(id) ON DELETE CASCADE,
  tenant_id BIGINT NOT NULL REFERENCES tenants(id) ON DELETE RESTRICT,
  tax_type_id BIGINT NOT NULL REFERENCES common_masters(id) ON DELETE RESTRICT,
  registration_status_id BIGINT REFERENCES common_masters(id) ON DELETE RESTRICT,
  registration_number VARCHAR(100),
  effective_date DATE,
  expiry_date DATE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT pk_tax_registrations PRIMARY KEY (id),
  CONSTRAINT ck_tax_registrations_owner CHECK (
    (CASE WHEN organization_id IS NOT NULL THEN 1 ELSE 0 END) +
    (CASE WHEN branch_id IS NOT NULL THEN 1 ELSE 0 END) +
    (CASE WHEN supplier_id IS NOT NULL THEN 1 ELSE 0 END) = 1
  ),
  CONSTRAINT ck_tax_registrations_dates CHECK (expiry_date IS NULL OR effective_date IS NULL OR expiry_date > effective_date)
);

CREATE INDEX idx_tax_registrations_organization_id ON tax_registrations(organization_id);
CREATE INDEX idx_tax_registrations_branch_id ON tax_registrations(branch_id);
CREATE INDEX idx_tax_registrations_supplier_id ON tax_registrations(supplier_id);
CREATE INDEX idx_tax_registrations_tenant_id ON tax_registrations(tenant_id);
CREATE INDEX idx_tax_registrations_tax_type_id ON tax_registrations(tax_type_id);
CREATE UNIQUE INDEX uq_tax_registrations_org_type ON tax_registrations(organization_id, tax_type_id) WHERE organization_id IS NOT NULL;
CREATE UNIQUE INDEX uq_tax_registrations_branch_type ON tax_registrations(branch_id, tax_type_id) WHERE branch_id IS NOT NULL;
CREATE UNIQUE INDEX uq_tax_registrations_supplier_type ON tax_registrations(supplier_id, tax_type_id) WHERE supplier_id IS NOT NULL;

-- One shared trigger function keeps tenant_id in sync for all three tables, resolving it from
-- whichever single owner column is set.
CREATE OR REPLACE FUNCTION sync_owner_tenant_id()
RETURNS TRIGGER AS $$
BEGIN
  IF NEW.organization_id IS NOT NULL THEN
    SELECT tenant_id INTO NEW.tenant_id FROM organizations WHERE id = NEW.organization_id;
  ELSIF NEW.branch_id IS NOT NULL THEN
    SELECT tenant_id INTO NEW.tenant_id FROM branches WHERE id = NEW.branch_id;
  ELSIF NEW.supplier_id IS NOT NULL THEN
    SELECT tenant_id INTO NEW.tenant_id FROM suppliers WHERE id = NEW.supplier_id;
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_addresses_sync_tenant
  BEFORE INSERT OR UPDATE OF organization_id, branch_id, supplier_id ON addresses
  FOR EACH ROW EXECUTE FUNCTION sync_owner_tenant_id();

CREATE TRIGGER trg_contacts_sync_tenant
  BEFORE INSERT OR UPDATE OF organization_id, branch_id, supplier_id ON contacts
  FOR EACH ROW EXECUTE FUNCTION sync_owner_tenant_id();

CREATE TRIGGER trg_tax_registrations_sync_tenant
  BEFORE INSERT OR UPDATE OF organization_id, branch_id, supplier_id ON tax_registrations
  FOR EACH ROW EXECUTE FUNCTION sync_owner_tenant_id();

-- Migrate existing organization data into the shared tables.
INSERT INTO addresses (organization_id, tenant_id, address_type_id, address_line_1, address_line_2, country_code, state_id, city, postal_code, landmark, is_primary, created_at, updated_at)
SELECT a.organization_id, o.tenant_id, a.address_type_id, a.address_line_1, a.address_line_2, a.country_code, a.state_id, a.city, a.postal_code, a.landmark, a.is_primary, a.created_at, a.updated_at
FROM organization_addresses a
JOIN organizations o ON o.id = a.organization_id;

INSERT INTO contacts (organization_id, tenant_id, contact_person, mobile_number, email, is_primary, created_at, updated_at)
SELECT c.organization_id, o.tenant_id, c.contact_person, c.mobile_number, c.email, false, c.created_at, c.updated_at
FROM organization_contacts c
JOIN organizations o ON o.id = c.organization_id;

-- Each organization's own inline "primary contact" fields become one is_primary contacts row.
INSERT INTO contacts (organization_id, tenant_id, contact_person, mobile_number, alternate_mobile_number, email, is_primary, created_at, updated_at)
SELECT id, tenant_id, primary_contact_person, mobile_number, alternate_contact_number, business_email, true, created_at, updated_at
FROM organizations;

INSERT INTO tax_registrations (organization_id, tenant_id, tax_type_id, registration_status_id, registration_number, effective_date, expiry_date, created_at, updated_at)
SELECT t.organization_id, o.tenant_id, t.tax_type_id, t.registration_status_id, t.registration_number, t.effective_date, t.expiry_date, t.created_at, t.updated_at
FROM organization_tax_registrations t
JOIN organizations o ON o.id = t.organization_id;

-- Each branch's single inline address/contact/tax fields become one row each in the shared tables.
INSERT INTO addresses (branch_id, tenant_id, address_line_1, address_line_2, country_code, state_id, district, city, postal_code, latitude, longitude, is_primary, created_at, updated_at)
SELECT id, tenant_id, address_line_1, address_line_2, country_code, state_id, district, city, postal_code, latitude, longitude, true, created_at, updated_at
FROM branches;

INSERT INTO contacts (branch_id, tenant_id, contact_person, designation, mobile_number, alternate_mobile_number, email, landline_number, is_primary, created_at, updated_at)
SELECT id, tenant_id, contact_person, designation, mobile_number, alternate_mobile_number, email, landline_number, true, created_at, updated_at
FROM branches;

INSERT INTO tax_registrations (branch_id, tenant_id, tax_type_id, registration_number, effective_date, expiry_date, created_at, updated_at)
SELECT id, tenant_id, tax_type_id, tax_registration_number, tax_effective_date, tax_expiry_date, created_at, updated_at
FROM branches
WHERE tax_type_id IS NOT NULL;

-- Each supplier's single inline address/contact/tax fields become one row each in the shared
-- tables (contact and tax registration were already optional for suppliers, so only migrate
-- when actually present).
INSERT INTO addresses (supplier_id, tenant_id, address_line_1, address_line_2, country_code, state_id, district, city, postal_code, is_primary, created_at, updated_at)
SELECT id, tenant_id, address_line_1, address_line_2, country_code, state_id, district, city, postal_code, true, created_at, updated_at
FROM suppliers;

INSERT INTO contacts (supplier_id, tenant_id, contact_person, designation, mobile_number, alternate_mobile_number, email, landline_number, is_primary, created_at, updated_at)
SELECT id, tenant_id, contact_person, designation, mobile_number, alternate_mobile_number, email, landline_number, true, created_at, updated_at
FROM suppliers
WHERE contact_person IS NOT NULL;

INSERT INTO tax_registrations (supplier_id, tenant_id, tax_type_id, registration_number, effective_date, expiry_date, created_at, updated_at)
SELECT id, tenant_id, tax_type_id, tax_registration_number, tax_effective_date, tax_expiry_date, created_at, updated_at
FROM suppliers
WHERE tax_type_id IS NOT NULL;

-- Drop the now-superseded organization-only child tables.
DROP TABLE organization_tax_registrations;
DROP TABLE organization_addresses;
DROP TABLE organization_contacts;

-- Drop the now-superseded inline columns (dropping a column automatically drops its own
-- indexes/constraints/FKs, so none of those need to be dropped explicitly first).
ALTER TABLE organizations
  DROP COLUMN primary_contact_person,
  DROP COLUMN business_email,
  DROP COLUMN mobile_number,
  DROP COLUMN alternate_contact_number;

ALTER TABLE branches
  DROP COLUMN address_line_1,
  DROP COLUMN address_line_2,
  DROP COLUMN country_code,
  DROP COLUMN state_id,
  DROP COLUMN district,
  DROP COLUMN city,
  DROP COLUMN postal_code,
  DROP COLUMN latitude,
  DROP COLUMN longitude,
  DROP COLUMN contact_person,
  DROP COLUMN designation,
  DROP COLUMN mobile_number,
  DROP COLUMN alternate_mobile_number,
  DROP COLUMN email,
  DROP COLUMN landline_number,
  DROP COLUMN tax_type_id,
  DROP COLUMN tax_registration_number,
  DROP COLUMN tax_effective_date,
  DROP COLUMN tax_expiry_date;

ALTER TABLE suppliers
  DROP COLUMN address_line_1,
  DROP COLUMN address_line_2,
  DROP COLUMN country_code,
  DROP COLUMN state_id,
  DROP COLUMN district,
  DROP COLUMN city,
  DROP COLUMN postal_code,
  DROP COLUMN contact_person,
  DROP COLUMN designation,
  DROP COLUMN mobile_number,
  DROP COLUMN alternate_mobile_number,
  DROP COLUMN email,
  DROP COLUMN landline_number,
  DROP COLUMN tax_type_id,
  DROP COLUMN tax_registration_number,
  DROP COLUMN tax_effective_date,
  DROP COLUMN tax_expiry_date;
