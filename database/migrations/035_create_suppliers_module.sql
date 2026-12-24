-- Supplier Master module: an organization's vendors/suppliers. Reuses common_masters for all new
-- dropdown categories (SUPPLIER_TYPE, PAYMENT_TERMS) and the existing country-scoped TAX_TYPE
-- master, per the "no duplicate master tables" rule - same approach as the Branch module.
--
-- A supplier is scoped to either the whole organization (branch_id NULL) or one specific branch
-- (branch_id set) - the "Associated With: Whole Organization / Specific Branch" choice. A branch's
-- effective supplier list is therefore "suppliers with branch_id = this branch OR branch_id IS
-- NULL", not a strict equality filter - this must be implemented at the query/service layer
-- wherever branch-scoped supplier lookups are added in a future purchasing milestone.
--
-- Tax registration is a single inline set of columns (tax_type_id/number/dates), mirroring
-- branches.* rather than the separate organization_tax_registrations child table, since a
-- supplier is only expected to carry one primary tax registration for this milestone.
--
-- tenant_id is denormalized onto suppliers (not derivable without a join) and trigger-maintained
-- from the selected organization, exactly like branches.tenant_id.

INSERT INTO common_masters (master_type, master_code, master_name, description, display_order) VALUES
    ('SUPPLIER_TYPE', 'RAW_MATERIAL', 'Raw Material', 'Supplies raw stone, aggregates or other raw materials', 1),
    ('SUPPLIER_TYPE', 'SPARE_PARTS', 'Spare Parts', 'Supplies machinery and equipment spare parts', 2),
    ('SUPPLIER_TYPE', 'FUEL', 'Fuel', 'Supplies diesel, petrol or other fuel', 3),
    ('SUPPLIER_TYPE', 'TRANSPORT', 'Transport', 'Provides transport or logistics services', 4),
    ('SUPPLIER_TYPE', 'SERVICES', 'Services', 'Provides maintenance, contracting or other services', 5),
    ('SUPPLIER_TYPE', 'OTHER', 'Other', 'Other supplier category', 6)
ON CONFLICT (master_type, master_code) DO NOTHING;

INSERT INTO common_masters (master_type, master_code, master_name, description, display_order) VALUES
    ('PAYMENT_TERMS', 'ADVANCE', 'Advance', 'Payment due in advance, before delivery', 1),
    ('PAYMENT_TERMS', 'AGAINST_DELIVERY', 'Against Delivery', 'Payment due on delivery', 2),
    ('PAYMENT_TERMS', 'NET_15', 'Net 15', 'Payment due within 15 days', 3),
    ('PAYMENT_TERMS', 'NET_30', 'Net 30', 'Payment due within 30 days', 4),
    ('PAYMENT_TERMS', 'NET_45', 'Net 45', 'Payment due within 45 days', 5),
    ('PAYMENT_TERMS', 'NET_60', 'Net 60', 'Payment due within 60 days', 6)
ON CONFLICT (master_type, master_code) DO NOTHING;

CREATE TABLE suppliers (
  id BIGSERIAL,
  organization_id BIGINT NOT NULL,
  tenant_id BIGINT NOT NULL,
  branch_id BIGINT,
  supplier_type_id BIGINT NOT NULL,
  supplier_name VARCHAR(150) NOT NULL,
  display_name VARCHAR(150),
  supplier_code VARCHAR(30) NOT NULL,
  business_description VARCHAR(500),
  website VARCHAR(255),
  address_line_1 VARCHAR(150) NOT NULL,
  address_line_2 VARCHAR(150),
  country_code VARCHAR(2) NOT NULL,
  state_id BIGINT NOT NULL,
  district VARCHAR(100),
  city VARCHAR(100) NOT NULL,
  postal_code VARCHAR(20),
  contact_person VARCHAR(150),
  designation VARCHAR(100),
  mobile_number VARCHAR(16),
  alternate_mobile_number VARCHAR(16),
  email VARCHAR(254),
  landline_number VARCHAR(20),
  tax_type_id BIGINT,
  tax_registration_number VARCHAR(50),
  tax_effective_date DATE,
  tax_expiry_date DATE,
  payment_terms_id BIGINT,
  credit_period_days INTEGER,
  currency_code VARCHAR(3),
  supplier_status VARCHAR(20) NOT NULL DEFAULT 'active',
  remarks VARCHAR(500),
  created_by BIGINT,
  updated_by BIGINT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT pk_suppliers PRIMARY KEY (id),
  CONSTRAINT uq_suppliers_org_code UNIQUE (organization_id, supplier_code),
  CONSTRAINT ck_suppliers_status CHECK (supplier_status IN ('active', 'inactive')),
  CONSTRAINT ck_suppliers_tax_dates CHECK (tax_expiry_date IS NULL OR tax_effective_date IS NULL OR tax_expiry_date > tax_effective_date),
  CONSTRAINT ck_suppliers_credit_period CHECK (credit_period_days IS NULL OR credit_period_days >= 0),
  CONSTRAINT fk_suppliers_organization FOREIGN KEY (organization_id) REFERENCES organizations (id) ON DELETE RESTRICT,
  CONSTRAINT fk_suppliers_tenant FOREIGN KEY (tenant_id) REFERENCES tenants (id) ON DELETE RESTRICT,
  CONSTRAINT fk_suppliers_branch FOREIGN KEY (branch_id) REFERENCES branches (id) ON DELETE RESTRICT,
  CONSTRAINT fk_suppliers_supplier_type FOREIGN KEY (supplier_type_id) REFERENCES common_masters (id) ON DELETE RESTRICT,
  CONSTRAINT fk_suppliers_country FOREIGN KEY (country_code) REFERENCES countries (iso2) ON DELETE RESTRICT,
  CONSTRAINT fk_suppliers_state FOREIGN KEY (state_id) REFERENCES common_masters (id) ON DELETE RESTRICT,
  CONSTRAINT fk_suppliers_tax_type FOREIGN KEY (tax_type_id) REFERENCES common_masters (id) ON DELETE RESTRICT,
  CONSTRAINT fk_suppliers_payment_terms FOREIGN KEY (payment_terms_id) REFERENCES common_masters (id) ON DELETE RESTRICT,
  CONSTRAINT fk_suppliers_created_by FOREIGN KEY (created_by) REFERENCES users (id) ON DELETE SET NULL,
  CONSTRAINT fk_suppliers_updated_by FOREIGN KEY (updated_by) REFERENCES users (id) ON DELETE SET NULL
);

COMMENT ON TABLE suppliers IS 'An organization''s vendors/suppliers. branch_id is nullable: NULL means the supplier is available to the whole organization; a set value scopes it to one specific branch. tenant_id is denormalized and trigger-maintained from organization_id, exactly like branches.tenant_id.';
COMMENT ON COLUMN suppliers.branch_id IS 'NULL = available to the whole organization ("Associated With: Whole Organization"). A future branch-scoped supplier lookup must match branch_id = :branchId OR branch_id IS NULL, not strict equality.';
COMMENT ON COLUMN suppliers.currency_code IS 'Free-text ISO 4217 code validated against the CURRENCY common master at the API layer - no FK constraint, matching organizations.base_currency_code.';

CREATE INDEX idx_suppliers_organization_id ON suppliers (organization_id);
CREATE INDEX idx_suppliers_tenant_id ON suppliers (tenant_id);
CREATE INDEX idx_suppliers_branch_id ON suppliers (branch_id);
CREATE INDEX idx_suppliers_supplier_type_id ON suppliers (supplier_type_id);
CREATE INDEX idx_suppliers_country_code ON suppliers (country_code);
CREATE INDEX idx_suppliers_state_id ON suppliers (state_id);
CREATE INDEX idx_suppliers_tax_type_id ON suppliers (tax_type_id);
CREATE INDEX idx_suppliers_payment_terms_id ON suppliers (payment_terms_id);
CREATE INDEX idx_suppliers_supplier_status ON suppliers (supplier_status);

CREATE OR REPLACE FUNCTION sync_supplier_tenant_id()
RETURNS TRIGGER AS $$
BEGIN
  SELECT tenant_id INTO NEW.tenant_id FROM organizations WHERE id = NEW.organization_id;

  IF NEW.tenant_id IS NULL THEN
    RAISE EXCEPTION 'organization % does not exist', NEW.organization_id;
  END IF;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_suppliers_sync_tenant
  BEFORE INSERT OR UPDATE OF organization_id ON suppliers
  FOR EACH ROW
  EXECUTE FUNCTION sync_supplier_tenant_id();

CREATE TABLE supplier_bank_accounts (
  id BIGSERIAL,
  supplier_id BIGINT NOT NULL,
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
  CONSTRAINT pk_supplier_bank_accounts PRIMARY KEY (id),
  CONSTRAINT uq_supplier_bank_accounts_identity UNIQUE (supplier_id, bank_name, account_number),
  CONSTRAINT ck_supplier_bank_accounts_status CHECK (account_status IN ('active', 'inactive')),
  CONSTRAINT fk_supplier_bank_accounts_supplier FOREIGN KEY (supplier_id) REFERENCES suppliers (id) ON DELETE CASCADE,
  CONSTRAINT fk_supplier_bank_accounts_account_type FOREIGN KEY (account_type_id) REFERENCES common_masters (id) ON DELETE RESTRICT,
  CONSTRAINT fk_supplier_bank_accounts_country FOREIGN KEY (country_code) REFERENCES countries (iso2) ON DELETE RESTRICT,
  CONSTRAINT fk_supplier_bank_accounts_purpose FOREIGN KEY (account_purpose_id) REFERENCES common_masters (id) ON DELETE RESTRICT
);

COMMENT ON TABLE supplier_bank_accounts IS 'Bank accounts held by a supplier, for future payment processing. account_number is the full value (text, to preserve leading zeros); account_number_last4 is a denormalized display helper, exactly like branch_bank_accounts. No encryption at rest is applied yet - same known limitation as the Branch module.';
COMMENT ON COLUMN supplier_bank_accounts.account_number IS 'Full account number, stored as text to preserve leading zeros. Masked to account_number_last4 in list/view API responses; only a dedicated reveal endpoint returns it in full.';

CREATE INDEX idx_supplier_bank_accounts_supplier_id ON supplier_bank_accounts (supplier_id);
CREATE INDEX idx_supplier_bank_accounts_account_type_id ON supplier_bank_accounts (account_type_id);
CREATE INDEX idx_supplier_bank_accounts_purpose_id ON supplier_bank_accounts (account_purpose_id);
CREATE INDEX idx_supplier_bank_accounts_country_code ON supplier_bank_accounts (country_code);
CREATE UNIQUE INDEX uq_supplier_bank_accounts_primary ON supplier_bank_accounts (supplier_id, currency_code, account_purpose_id) WHERE is_primary_account;
