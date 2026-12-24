-- Generic reusable master table backing every configuration-driven dropdown in the application
-- (industry type, organization type, state, tax type, currency, time zone, language, address
-- type, tax registration status, date format, number format, and future dropdown categories).
-- Country is deliberately NOT a master_type here - the existing `countries` table (see
-- 011_create_countries_table.sql) already owns country reference data; country_code below is a
-- loose FK into it so country-scoped masters (STATE, TAX_TYPE) don't duplicate that table.

CREATE TABLE common_masters (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    master_type VARCHAR(50) NOT NULL,
    master_code VARCHAR(100) NOT NULL,
    master_name VARCHAR(150) NOT NULL,
    description VARCHAR(500),
    parent_id UUID,
    country_code VARCHAR(2),
    display_order INTEGER NOT NULL DEFAULT 0,
    is_default BOOLEAN NOT NULL DEFAULT FALSE,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    metadata JSONB,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

ALTER TABLE common_masters
  ADD CONSTRAINT fk_common_masters_parent FOREIGN KEY (parent_id) REFERENCES common_masters (id) ON DELETE RESTRICT;

-- NULL country_code (the common case - most master types aren't country-scoped) is simply not
-- checked by a foreign key in Postgres, so this stays optional.
ALTER TABLE common_masters
  ADD CONSTRAINT fk_common_masters_country FOREIGN KEY (country_code) REFERENCES countries (iso2) ON DELETE RESTRICT;

ALTER TABLE common_masters
  ADD CONSTRAINT uq_common_masters_type_code UNIQUE (master_type, master_code);

CREATE INDEX idx_common_masters_type_active_order ON common_masters (master_type, is_active, display_order);
CREATE INDEX idx_common_masters_parent_id ON common_masters (parent_id);
CREATE INDEX idx_common_masters_country_code ON common_masters (country_code);

COMMENT ON TABLE common_masters IS 'Generic master data for configuration-driven dropdowns. See documentation/database/DATABASE_STANDARDS.md for the master_type catalogue. Country reference data lives in the dedicated `countries` table, not here.';

-- Industry Type (initially Crusher and Quarry only, per the organization setup milestone scope)
INSERT INTO common_masters (master_type, master_code, master_name, display_order, is_default) VALUES
    ('INDUSTRY_TYPE', 'CRUSHER', 'Crusher', 1, TRUE),
    ('INDUSTRY_TYPE', 'QUARRY', 'Quarry', 2, FALSE)
ON CONFLICT (master_type, master_code) DO NOTHING;

-- Organization Type
INSERT INTO common_masters (master_type, master_code, master_name, display_order) VALUES
    ('ORGANIZATION_TYPE', 'PROPRIETORSHIP', 'Proprietorship', 1),
    ('ORGANIZATION_TYPE', 'PARTNERSHIP', 'Partnership', 2),
    ('ORGANIZATION_TYPE', 'LLP', 'Limited Liability Partnership', 3),
    ('ORGANIZATION_TYPE', 'PRIVATE_LIMITED', 'Private Limited', 4),
    ('ORGANIZATION_TYPE', 'PUBLIC_LIMITED', 'Public Limited', 5),
    ('ORGANIZATION_TYPE', 'OPC', 'One Person Company', 6),
    ('ORGANIZATION_TYPE', 'OTHER', 'Other', 7)
ON CONFLICT (master_type, master_code) DO NOTHING;

-- State / Province (sample India states; extend via master data, not code, for other countries)
INSERT INTO common_masters (master_type, master_code, master_name, country_code, display_order) VALUES
    ('STATE', 'IN-TN', 'Tamil Nadu', 'IN', 1),
    ('STATE', 'IN-KA', 'Karnataka', 'IN', 2),
    ('STATE', 'IN-KL', 'Kerala', 'IN', 3),
    ('STATE', 'IN-AP', 'Andhra Pradesh', 'IN', 4),
    ('STATE', 'IN-TS', 'Telangana', 'IN', 5),
    ('STATE', 'IN-MH', 'Maharashtra', 'IN', 6)
ON CONFLICT (master_type, master_code) DO NOTHING;

-- Tax Type (country-scoped; metadata drives the dynamic field label/placeholder/length/expiry UI)
INSERT INTO common_masters (master_type, master_code, master_name, country_code, display_order, metadata) VALUES
    ('TAX_TYPE', 'IN-GST', 'Goods and Services Tax', 'IN', 1,
        '{"fieldLabel":"GSTIN","placeholder":"Enter GSTIN","minLength":15,"maxLength":15,"registrationRequired":true,"expiryDateApplicable":false}'),
    ('TAX_TYPE', 'IN-PAN', 'Permanent Account Number', 'IN', 2,
        '{"fieldLabel":"PAN Number","placeholder":"Enter PAN","minLength":10,"maxLength":10,"registrationRequired":false,"expiryDateApplicable":false}'),
    ('TAX_TYPE', 'IN-TAN', 'Tax Deduction Account Number', 'IN', 3,
        '{"fieldLabel":"TAN Number","placeholder":"Enter TAN","minLength":10,"maxLength":10,"registrationRequired":false,"expiryDateApplicable":false}'),
    ('TAX_TYPE', 'GB-VAT', 'Value Added Tax', 'GB', 4,
        '{"fieldLabel":"VAT Registration Number","placeholder":"Enter VAT Registration Number","registrationRequired":false,"expiryDateApplicable":false}'),
    ('TAX_TYPE', 'AE-VAT', 'Value Added Tax', 'AE', 5,
        '{"fieldLabel":"VAT Registration Number","placeholder":"Enter VAT Registration Number","registrationRequired":false,"expiryDateApplicable":false}'),
    ('TAX_TYPE', 'US-EIN', 'Employer Identification Number', 'US', 6,
        '{"fieldLabel":"Employer Identification Number","placeholder":"Enter EIN","minLength":9,"maxLength":9,"registrationRequired":false,"expiryDateApplicable":false}')
ON CONFLICT (master_type, master_code) DO NOTHING;

-- Tax Registration Status
INSERT INTO common_masters (master_type, master_code, master_name, display_order) VALUES
    ('TAX_REGISTRATION_STATUS', 'REGISTERED', 'Registered', 1),
    ('TAX_REGISTRATION_STATUS', 'NOT_REGISTERED', 'Not Registered', 2),
    ('TAX_REGISTRATION_STATUS', 'APPLIED', 'Applied', 3),
    ('TAX_REGISTRATION_STATUS', 'EXEMPT', 'Exempt', 4),
    ('TAX_REGISTRATION_STATUS', 'NOT_APPLICABLE', 'Not Applicable', 5)
ON CONFLICT (master_type, master_code) DO NOTHING;

-- Currency (ISO 4217)
INSERT INTO common_masters (master_type, master_code, master_name, display_order) VALUES
    ('CURRENCY', 'INR', 'Indian Rupee', 1),
    ('CURRENCY', 'AED', 'UAE Dirham', 2),
    ('CURRENCY', 'GBP', 'British Pound', 3),
    ('CURRENCY', 'USD', 'US Dollar', 4)
ON CONFLICT (master_type, master_code) DO NOTHING;

-- Time Zone (IANA identifiers)
INSERT INTO common_masters (master_type, master_code, master_name, display_order) VALUES
    ('TIME_ZONE', 'Asia/Kolkata', 'India Standard Time', 1),
    ('TIME_ZONE', 'Asia/Dubai', 'Gulf Standard Time', 2),
    ('TIME_ZONE', 'Europe/London', 'United Kingdom Time', 3),
    ('TIME_ZONE', 'America/New_York', 'Eastern Time', 4)
ON CONFLICT (master_type, master_code) DO NOTHING;

-- Language
INSERT INTO common_masters (master_type, master_code, master_name, display_order) VALUES
    ('LANGUAGE', 'en', 'English', 1),
    ('LANGUAGE', 'ta', 'Tamil', 2),
    ('LANGUAGE', 'hi', 'Hindi', 3),
    ('LANGUAGE', 'ar', 'Arabic', 4)
ON CONFLICT (master_type, master_code) DO NOTHING;

-- Address Type
INSERT INTO common_masters (master_type, master_code, master_name, display_order) VALUES
    ('ADDRESS_TYPE', 'REGISTERED_OFFICE', 'Registered Office', 1),
    ('ADDRESS_TYPE', 'CORPORATE_OFFICE', 'Corporate Office', 2),
    ('ADDRESS_TYPE', 'BUSINESS_ADDRESS', 'Business Address', 3)
ON CONFLICT (master_type, master_code) DO NOTHING;

-- Date Format
INSERT INTO common_masters (master_type, master_code, master_name, display_order) VALUES
    ('DATE_FORMAT', 'DD-MM-YYYY', 'DD-MM-YYYY', 1),
    ('DATE_FORMAT', 'MM-DD-YYYY', 'MM-DD-YYYY', 2),
    ('DATE_FORMAT', 'YYYY-MM-DD', 'YYYY-MM-DD', 3)
ON CONFLICT (master_type, master_code) DO NOTHING;

-- Number Format
INSERT INTO common_masters (master_type, master_code, master_name, display_order) VALUES
    ('NUMBER_FORMAT', 'EN_IN', '1,23,456.78', 1),
    ('NUMBER_FORMAT', 'EN_US', '123,456.78', 2),
    ('NUMBER_FORMAT', 'DE_DE', '123.456,78', 3)
ON CONFLICT (master_type, master_code) DO NOTHING;
