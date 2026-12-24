-- Extends the existing `organizations` table (created in 007_create_organizations_table.sql)
-- with the fields captured by the Organization Setup form. No rows exist yet (organization
-- creation has had no code path until now), so these columns are added NOT NULL directly where
-- the form requires them, with no backfill step needed.

ALTER TABLE organizations ADD COLUMN display_name VARCHAR(100);
ALTER TABLE organizations ADD COLUMN business_description VARCHAR(500);
ALTER TABLE organizations ADD COLUMN website VARCHAR(255);
ALTER TABLE organizations ADD COLUMN logo_file_name VARCHAR(255);
ALTER TABLE organizations ADD COLUMN logo_mime_type VARCHAR(100);
ALTER TABLE organizations ADD COLUMN logo_size_bytes INTEGER;

ALTER TABLE organizations ADD COLUMN organization_type_id UUID NOT NULL;
ALTER TABLE organizations ADD COLUMN industry_type_id UUID NOT NULL;

ALTER TABLE organizations
  ADD CONSTRAINT fk_organizations_organization_type FOREIGN KEY (organization_type_id) REFERENCES common_masters (id) ON DELETE RESTRICT;
ALTER TABLE organizations
  ADD CONSTRAINT fk_organizations_industry_type FOREIGN KEY (industry_type_id) REFERENCES common_masters (id) ON DELETE RESTRICT;

-- Country/currency/time zone/date/number/language are stored as validated master codes rather
-- than foreign-key ids, matching how `countries.default_currency_code` already stores a plain
-- ISO 4217 code with no formal FK - the backend validates each against active master rows on
-- submit (see OrganizationSetupService), it just isn't enforced again at the database level here.
ALTER TABLE organizations ADD COLUMN country_code VARCHAR(2) NOT NULL;
ALTER TABLE organizations ADD COLUMN base_currency_code VARCHAR(3) NOT NULL;
ALTER TABLE organizations ADD COLUMN timezone VARCHAR(50) NOT NULL;
ALTER TABLE organizations ADD COLUMN date_format VARCHAR(20) NOT NULL;
ALTER TABLE organizations ADD COLUMN number_format VARCHAR(20) NOT NULL;
ALTER TABLE organizations ADD COLUMN language_code VARCHAR(10) NOT NULL;

ALTER TABLE organizations
  ADD CONSTRAINT fk_organizations_country FOREIGN KEY (country_code) REFERENCES countries (iso2) ON DELETE RESTRICT;

ALTER TABLE organizations ADD COLUMN primary_contact_person VARCHAR(100) NOT NULL;
ALTER TABLE organizations ADD COLUMN business_email VARCHAR(255) NOT NULL;
ALTER TABLE organizations ADD COLUMN mobile_number VARCHAR(20) NOT NULL;
ALTER TABLE organizations ADD COLUMN alternate_contact_number VARCHAR(20);

CREATE INDEX idx_organizations_organization_type_id ON organizations (organization_type_id);
CREATE INDEX idx_organizations_industry_type_id ON organizations (industry_type_id);
CREATE INDEX idx_organizations_country_code ON organizations (country_code);

COMMENT ON COLUMN organizations.display_name IS 'Defaults to organization_name in the application layer when left blank - not enforced by the database.';
