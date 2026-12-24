-- Branch Master module: one organization can have multiple branches (Head Office, Crusher
-- Plant, Quarry, Warehouse, etc.). Reuses the existing common_masters table for all new
-- dropdown categories (BRANCH_ENTITY_TYPE, ACCOUNT_TYPE, ACCOUNT_PURPOSE) rather than creating
-- dedicated master tables, per the architecture's "no duplicate master tables" rule. Tax Type
-- reuses the existing country-scoped TAX_TYPE master (IN-GST, etc.) already seeded for
-- organizations, rather than seeding a second, more generic set of tax-type codes.
--
-- District has no existing master table and state->district hierarchy data was out of scope to
-- seed for this milestone, so it is a free-text column here, like city - a documented, narrower
-- scope than the "database-driven dropdown where available" ask.
--
-- tenant_id is denormalized onto branches (not derivable without a join) and trigger-maintained
-- from the selected organization, exactly like user_organization_memberships.tenant_id.

INSERT INTO common_masters (master_type, master_code, master_name, description, display_order) VALUES
    ('BRANCH_ENTITY_TYPE', 'HEAD_OFFICE', 'Head Office', 'Main administrative office', 1),
    ('BRANCH_ENTITY_TYPE', 'REGISTERED_OFFICE', 'Registered Office', 'Registered business location', 2),
    ('BRANCH_ENTITY_TYPE', 'CRUSHER_PLANT', 'Crusher Plant', 'Stone crushing facility', 3),
    ('BRANCH_ENTITY_TYPE', 'QUARRY', 'Quarry', 'Quarry/mining operational location', 4),
    ('BRANCH_ENTITY_TYPE', 'STOCKYARD', 'Stockyard', 'Material storage yard', 5),
    ('BRANCH_ENTITY_TYPE', 'WAREHOUSE', 'Warehouse', 'General storage facility', 6),
    ('BRANCH_ENTITY_TYPE', 'DISPATCH_YARD', 'Dispatch Yard', 'Material dispatch location', 7),
    ('BRANCH_ENTITY_TYPE', 'SALES_OFFICE', 'Sales Office', 'Sales and customer operations', 8),
    ('BRANCH_ENTITY_TYPE', 'OTHER', 'Other', 'Other operational establishment', 9)
ON CONFLICT (master_type, master_code) DO NOTHING;

INSERT INTO common_masters (master_type, master_code, master_name, display_order) VALUES
    ('ACCOUNT_TYPE', 'SAVINGS', 'Savings', 1),
    ('ACCOUNT_TYPE', 'CURRENT', 'Current', 2),
    ('ACCOUNT_TYPE', 'CASH_CREDIT', 'Cash Credit', 3),
    ('ACCOUNT_TYPE', 'OVERDRAFT', 'Overdraft', 4),
    ('ACCOUNT_TYPE', 'FIXED_DEPOSIT', 'Fixed Deposit', 5),
    ('ACCOUNT_TYPE', 'OTHER', 'Other', 6)
ON CONFLICT (master_type, master_code) DO NOTHING;

INSERT INTO common_masters (master_type, master_code, master_name, display_order) VALUES
    ('ACCOUNT_PURPOSE', 'GENERAL_OPERATIONS', 'General Operations', 1),
    ('ACCOUNT_PURPOSE', 'CUSTOMER_RECEIPTS', 'Customer Receipts', 2),
    ('ACCOUNT_PURPOSE', 'SUPPLIER_PAYMENTS', 'Supplier Payments', 3),
    ('ACCOUNT_PURPOSE', 'PAYROLL', 'Payroll', 4),
    ('ACCOUNT_PURPOSE', 'STATUTORY_PAYMENTS', 'Statutory Payments', 5),
    ('ACCOUNT_PURPOSE', 'OTHER', 'Other', 6)
ON CONFLICT (master_type, master_code) DO NOTHING;

CREATE TABLE branches (
  id BIGSERIAL,
  organization_id BIGINT NOT NULL,
  tenant_id BIGINT NOT NULL,
  branch_entity_type_id BIGINT NOT NULL,
  parent_branch_id BIGINT,
  branch_name VARCHAR(150) NOT NULL,
  branch_code VARCHAR(30) NOT NULL,
  display_name VARCHAR(150),
  branch_description VARCHAR(500),
  effective_from DATE NOT NULL,
  effective_to DATE,
  address_line_1 VARCHAR(150) NOT NULL,
  address_line_2 VARCHAR(150),
  country_code VARCHAR(2) NOT NULL,
  state_id BIGINT NOT NULL,
  district VARCHAR(100),
  city VARCHAR(100) NOT NULL,
  postal_code VARCHAR(20) NOT NULL,
  latitude NUMERIC(9, 6),
  longitude NUMERIC(9, 6),
  contact_person VARCHAR(150) NOT NULL,
  designation VARCHAR(100),
  mobile_number VARCHAR(16) NOT NULL,
  alternate_mobile_number VARCHAR(16),
  email VARCHAR(254),
  landline_number VARCHAR(20),
  tax_type_id BIGINT,
  tax_registration_number VARCHAR(50),
  tax_effective_date DATE,
  tax_expiry_date DATE,
  is_primary_branch BOOLEAN NOT NULL DEFAULT FALSE,
  branch_status VARCHAR(20) NOT NULL DEFAULT 'active',
  remarks VARCHAR(500),
  created_by BIGINT,
  updated_by BIGINT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT pk_branches PRIMARY KEY (id),
  CONSTRAINT uq_branches_org_code UNIQUE (organization_id, branch_code),
  CONSTRAINT ck_branches_status CHECK (branch_status IN ('active', 'inactive')),
  CONSTRAINT ck_branches_effective_dates CHECK (effective_to IS NULL OR effective_to > effective_from),
  CONSTRAINT ck_branches_tax_dates CHECK (tax_expiry_date IS NULL OR tax_effective_date IS NULL OR tax_expiry_date > tax_effective_date),
  CONSTRAINT ck_branches_latitude CHECK (latitude IS NULL OR (latitude BETWEEN -90 AND 90)),
  CONSTRAINT ck_branches_longitude CHECK (longitude IS NULL OR (longitude BETWEEN -180 AND 180)),
  CONSTRAINT fk_branches_organization FOREIGN KEY (organization_id) REFERENCES organizations (id) ON DELETE RESTRICT,
  CONSTRAINT fk_branches_tenant FOREIGN KEY (tenant_id) REFERENCES tenants (id) ON DELETE RESTRICT,
  CONSTRAINT fk_branches_entity_type FOREIGN KEY (branch_entity_type_id) REFERENCES common_masters (id) ON DELETE RESTRICT,
  CONSTRAINT fk_branches_parent FOREIGN KEY (parent_branch_id) REFERENCES branches (id) ON DELETE RESTRICT,
  CONSTRAINT fk_branches_country FOREIGN KEY (country_code) REFERENCES countries (iso2) ON DELETE RESTRICT,
  CONSTRAINT fk_branches_state FOREIGN KEY (state_id) REFERENCES common_masters (id) ON DELETE RESTRICT,
  CONSTRAINT fk_branches_tax_type FOREIGN KEY (tax_type_id) REFERENCES common_masters (id) ON DELETE RESTRICT,
  CONSTRAINT fk_branches_created_by FOREIGN KEY (created_by) REFERENCES users (id) ON DELETE SET NULL,
  CONSTRAINT fk_branches_updated_by FOREIGN KEY (updated_by) REFERENCES users (id) ON DELETE SET NULL
);

COMMENT ON TABLE branches IS 'Operational establishments (Head Office, Crusher Plant, Quarry, Warehouse, etc.) under an organization. tenant_id is denormalized and trigger-maintained from organization_id, exactly like user_organization_memberships.tenant_id.';
COMMENT ON COLUMN branches.district IS 'Free text - no district master/hierarchy exists yet. Documented scope reduction from the original "database-driven dropdown where available" requirement.';

CREATE INDEX idx_branches_organization_id ON branches (organization_id);
CREATE INDEX idx_branches_tenant_id ON branches (tenant_id);
CREATE INDEX idx_branches_entity_type_id ON branches (branch_entity_type_id);
CREATE INDEX idx_branches_parent_branch_id ON branches (parent_branch_id);
CREATE INDEX idx_branches_country_code ON branches (country_code);
CREATE INDEX idx_branches_state_id ON branches (state_id);
CREATE INDEX idx_branches_tax_type_id ON branches (tax_type_id);
CREATE INDEX idx_branches_branch_status ON branches (branch_status);
CREATE UNIQUE INDEX uq_branches_org_primary ON branches (organization_id) WHERE is_primary_branch;

CREATE OR REPLACE FUNCTION sync_branch_tenant_id()
RETURNS TRIGGER AS $$
BEGIN
  SELECT tenant_id INTO NEW.tenant_id FROM organizations WHERE id = NEW.organization_id;

  IF NEW.tenant_id IS NULL THEN
    RAISE EXCEPTION 'organization % does not exist', NEW.organization_id;
  END IF;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_branches_sync_tenant
  BEFORE INSERT OR UPDATE OF organization_id ON branches
  FOR EACH ROW
  EXECUTE FUNCTION sync_branch_tenant_id();

CREATE TABLE branch_bank_accounts (
  id BIGSERIAL,
  branch_id BIGINT NOT NULL,
  bank_name VARCHAR(150) NOT NULL,
  bank_branch_name VARCHAR(150) NOT NULL,
  account_holder_name VARCHAR(150) NOT NULL,
  account_number VARCHAR(34) NOT NULL,
  account_number_last4 VARCHAR(4) NOT NULL,
  account_type_id BIGINT NOT NULL,
  ifsc_code VARCHAR(11),
  swift_code VARCHAR(11),
  micr_code VARCHAR(9),
  bank_address VARCHAR(250),
  country_code VARCHAR(2) NOT NULL,
  currency_code VARCHAR(3) NOT NULL,
  account_purpose_id BIGINT NOT NULL,
  is_primary_account BOOLEAN NOT NULL DEFAULT FALSE,
  account_status VARCHAR(20) NOT NULL DEFAULT 'active',
  remarks VARCHAR(500),
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT pk_branch_bank_accounts PRIMARY KEY (id),
  CONSTRAINT uq_branch_bank_accounts_identity UNIQUE (branch_id, bank_name, account_number),
  CONSTRAINT ck_branch_bank_accounts_status CHECK (account_status IN ('active', 'inactive')),
  CONSTRAINT fk_branch_bank_accounts_branch FOREIGN KEY (branch_id) REFERENCES branches (id) ON DELETE CASCADE,
  CONSTRAINT fk_branch_bank_accounts_account_type FOREIGN KEY (account_type_id) REFERENCES common_masters (id) ON DELETE RESTRICT,
  CONSTRAINT fk_branch_bank_accounts_country FOREIGN KEY (country_code) REFERENCES countries (iso2) ON DELETE RESTRICT,
  CONSTRAINT fk_branch_bank_accounts_purpose FOREIGN KEY (account_purpose_id) REFERENCES common_masters (id) ON DELETE RESTRICT
);

COMMENT ON TABLE branch_bank_accounts IS 'Bank accounts held by a branch. account_number is the full value (text, to preserve leading zeros); account_number_last4 is a denormalized display helper so list/view screens can show a masked number without decrypting or re-deriving it. No encryption at rest is applied yet - see the Branch module README for this known limitation.';
COMMENT ON COLUMN branch_bank_accounts.account_number IS 'Full account number, stored as text to preserve leading zeros. Masked to account_number_last4 in list/view API responses; only a dedicated reveal endpoint returns it in full.';

CREATE INDEX idx_branch_bank_accounts_branch_id ON branch_bank_accounts (branch_id);
CREATE INDEX idx_branch_bank_accounts_account_type_id ON branch_bank_accounts (account_type_id);
CREATE INDEX idx_branch_bank_accounts_purpose_id ON branch_bank_accounts (account_purpose_id);
CREATE INDEX idx_branch_bank_accounts_country_code ON branch_bank_accounts (country_code);
CREATE UNIQUE INDEX uq_branch_bank_accounts_primary ON branch_bank_accounts (branch_id, currency_code, account_purpose_id) WHERE is_primary_account;
