-- Customer Master module: an organization's customers/buyers. Mirrors the Supplier Master module
-- (migration 035) structurally - same "Associated With: Whole Organization / Specific Branch"
-- scoping, and multiple addresses/contacts/tax registrations/bank accounts via the shared tables
-- introduced in migrations 036-038, extended here with a fourth owner column (customer_id).
--
-- Difference from Supplier: customers additionally carry a nullable credit_limit, for AR credit
-- control - suppliers have no equivalent concept.
--
-- tenant_id is denormalized onto customers (not derivable without a join) and trigger-maintained
-- from the selected organization, exactly like suppliers.tenant_id/branches.tenant_id.

INSERT INTO common_masters (master_type, master_code, master_name, description, display_order) VALUES
    ('CUSTOMER_TYPE', 'RETAIL', 'Retail', 'Individual or walk-in retail buyer', 1),
    ('CUSTOMER_TYPE', 'WHOLESALE', 'Wholesale', 'Bulk-buying wholesale customer', 2),
    ('CUSTOMER_TYPE', 'DISTRIBUTOR', 'Distributor', 'Distributes to its own downstream customers', 3),
    ('CUSTOMER_TYPE', 'GOVERNMENT', 'Government', 'Government department or public-sector buyer', 4),
    ('CUSTOMER_TYPE', 'EXPORT', 'Export', 'Overseas / export customer', 5),
    ('CUSTOMER_TYPE', 'OTHER', 'Other', 'Other customer category', 6)
ON CONFLICT (master_type, master_code) DO NOTHING;

CREATE TABLE customers (
  id BIGSERIAL,
  organization_id BIGINT NOT NULL,
  tenant_id BIGINT NOT NULL,
  branch_id BIGINT,
  customer_type_id BIGINT NOT NULL,
  customer_name VARCHAR(150) NOT NULL,
  display_name VARCHAR(150),
  customer_code VARCHAR(30) NOT NULL,
  business_description VARCHAR(500),
  website VARCHAR(255),
  payment_terms_id BIGINT,
  credit_period_days INTEGER,
  credit_limit NUMERIC(14, 2),
  currency_code VARCHAR(3),
  customer_status VARCHAR(20) NOT NULL DEFAULT 'active',
  remarks VARCHAR(500),
  created_by BIGINT,
  updated_by BIGINT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT pk_customers PRIMARY KEY (id),
  CONSTRAINT uq_customers_org_code UNIQUE (organization_id, customer_code),
  CONSTRAINT ck_customers_status CHECK (customer_status IN ('active', 'inactive')),
  CONSTRAINT ck_customers_credit_period CHECK (credit_period_days IS NULL OR credit_period_days >= 0),
  CONSTRAINT ck_customers_credit_limit CHECK (credit_limit IS NULL OR credit_limit >= 0),
  CONSTRAINT fk_customers_organization FOREIGN KEY (organization_id) REFERENCES organizations (id) ON DELETE RESTRICT,
  CONSTRAINT fk_customers_tenant FOREIGN KEY (tenant_id) REFERENCES tenants (id) ON DELETE RESTRICT,
  CONSTRAINT fk_customers_branch FOREIGN KEY (branch_id) REFERENCES branches (id) ON DELETE RESTRICT,
  CONSTRAINT fk_customers_customer_type FOREIGN KEY (customer_type_id) REFERENCES common_masters (id) ON DELETE RESTRICT,
  CONSTRAINT fk_customers_payment_terms FOREIGN KEY (payment_terms_id) REFERENCES common_masters (id) ON DELETE RESTRICT,
  CONSTRAINT fk_customers_created_by FOREIGN KEY (created_by) REFERENCES users (id) ON DELETE SET NULL,
  CONSTRAINT fk_customers_updated_by FOREIGN KEY (updated_by) REFERENCES users (id) ON DELETE SET NULL
);

COMMENT ON TABLE customers IS 'An organization''s customers/buyers. branch_id is nullable: NULL means the customer is available to the whole organization; a set value scopes it to one specific branch. tenant_id is denormalized and trigger-maintained from organization_id, exactly like suppliers.tenant_id.';
COMMENT ON COLUMN customers.branch_id IS 'NULL = available to the whole organization ("Associated With: Whole Organization"). A future branch-scoped customer lookup must match branch_id = :branchId OR branch_id IS NULL, not strict equality.';
COMMENT ON COLUMN customers.credit_limit IS 'Maximum outstanding receivable balance allowed for this customer, in currency_code. NULL = no limit enforced. No supplier equivalent - suppliers are not extended credit by this organization.';
COMMENT ON COLUMN customers.currency_code IS 'Free-text ISO 4217 code validated against the CURRENCY common master at the API layer - no FK constraint, matching suppliers.currency_code.';

CREATE INDEX idx_customers_organization_id ON customers (organization_id);
CREATE INDEX idx_customers_tenant_id ON customers (tenant_id);
CREATE INDEX idx_customers_branch_id ON customers (branch_id);
CREATE INDEX idx_customers_customer_type_id ON customers (customer_type_id);
CREATE INDEX idx_customers_payment_terms_id ON customers (payment_terms_id);
CREATE INDEX idx_customers_customer_status ON customers (customer_status);

CREATE OR REPLACE FUNCTION sync_customer_tenant_id()
RETURNS TRIGGER AS $$
BEGIN
  SELECT tenant_id INTO NEW.tenant_id FROM organizations WHERE id = NEW.organization_id;

  IF NEW.tenant_id IS NULL THEN
    RAISE EXCEPTION 'organization % does not exist', NEW.organization_id;
  END IF;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_customers_sync_tenant
  BEFORE INSERT OR UPDATE OF organization_id ON customers
  FOR EACH ROW
  EXECUTE FUNCTION sync_customer_tenant_id();

-- Extend the shared addresses/contacts/tax_registrations/bank_accounts tables (migrations 036-038)
-- with a fourth owner column, so a customer can carry multiple addresses, contacts, tax
-- registrations and bank accounts, exactly like organizations/branches/suppliers.

ALTER TABLE addresses ADD COLUMN customer_id BIGINT REFERENCES customers(id) ON DELETE CASCADE;
ALTER TABLE contacts ADD COLUMN customer_id BIGINT REFERENCES customers(id) ON DELETE CASCADE;
ALTER TABLE tax_registrations ADD COLUMN customer_id BIGINT REFERENCES customers(id) ON DELETE CASCADE;
ALTER TABLE bank_accounts ADD COLUMN customer_id BIGINT REFERENCES customers(id) ON DELETE CASCADE;

ALTER TABLE addresses DROP CONSTRAINT ck_addresses_owner;
ALTER TABLE addresses ADD CONSTRAINT ck_addresses_owner CHECK (
  (CASE WHEN organization_id IS NOT NULL THEN 1 ELSE 0 END) +
  (CASE WHEN branch_id IS NOT NULL THEN 1 ELSE 0 END) +
  (CASE WHEN supplier_id IS NOT NULL THEN 1 ELSE 0 END) +
  (CASE WHEN warehouse_id IS NOT NULL THEN 1 ELSE 0 END) +
  (CASE WHEN customer_id IS NOT NULL THEN 1 ELSE 0 END) = 1
);

ALTER TABLE contacts DROP CONSTRAINT ck_contacts_owner;
ALTER TABLE contacts ADD CONSTRAINT ck_contacts_owner CHECK (
  (CASE WHEN organization_id IS NOT NULL THEN 1 ELSE 0 END) +
  (CASE WHEN branch_id IS NOT NULL THEN 1 ELSE 0 END) +
  (CASE WHEN supplier_id IS NOT NULL THEN 1 ELSE 0 END) +
  (CASE WHEN warehouse_id IS NOT NULL THEN 1 ELSE 0 END) +
  (CASE WHEN customer_id IS NOT NULL THEN 1 ELSE 0 END) = 1
);

ALTER TABLE tax_registrations DROP CONSTRAINT ck_tax_registrations_owner;
ALTER TABLE tax_registrations ADD CONSTRAINT ck_tax_registrations_owner CHECK (
  (CASE WHEN organization_id IS NOT NULL THEN 1 ELSE 0 END) +
  (CASE WHEN branch_id IS NOT NULL THEN 1 ELSE 0 END) +
  (CASE WHEN supplier_id IS NOT NULL THEN 1 ELSE 0 END) +
  (CASE WHEN customer_id IS NOT NULL THEN 1 ELSE 0 END) = 1
);

ALTER TABLE bank_accounts DROP CONSTRAINT ck_bank_accounts_owner;
ALTER TABLE bank_accounts ADD CONSTRAINT ck_bank_accounts_owner CHECK (
  (CASE WHEN branch_id IS NOT NULL THEN 1 ELSE 0 END) +
  (CASE WHEN supplier_id IS NOT NULL THEN 1 ELSE 0 END) +
  (CASE WHEN customer_id IS NOT NULL THEN 1 ELSE 0 END) = 1
);

CREATE INDEX idx_addresses_customer_id ON addresses(customer_id);
CREATE INDEX idx_contacts_customer_id ON contacts(customer_id);
CREATE INDEX idx_tax_registrations_customer_id ON tax_registrations(customer_id);
CREATE INDEX idx_bank_accounts_customer_id ON bank_accounts(customer_id);

CREATE UNIQUE INDEX uq_addresses_customer_primary ON addresses(customer_id) WHERE is_primary AND customer_id IS NOT NULL;
CREATE UNIQUE INDEX uq_contacts_customer_primary ON contacts(customer_id) WHERE is_primary AND customer_id IS NOT NULL;
CREATE UNIQUE INDEX uq_tax_registrations_customer_type ON tax_registrations(customer_id, tax_type_id) WHERE customer_id IS NOT NULL;
CREATE UNIQUE INDEX uq_bank_accounts_customer_identity ON bank_accounts(customer_id, bank_name, account_number) WHERE customer_id IS NOT NULL;
CREATE UNIQUE INDEX uq_bank_accounts_customer_primary ON bank_accounts(customer_id, currency_code, account_purpose_id) WHERE is_primary_account AND customer_id IS NOT NULL;

CREATE OR REPLACE FUNCTION sync_owner_tenant_id()
RETURNS TRIGGER AS $$
BEGIN
  IF NEW.organization_id IS NOT NULL THEN
    SELECT tenant_id INTO NEW.tenant_id FROM organizations WHERE id = NEW.organization_id;
  ELSIF NEW.branch_id IS NOT NULL THEN
    SELECT tenant_id INTO NEW.tenant_id FROM branches WHERE id = NEW.branch_id;
  ELSIF NEW.supplier_id IS NOT NULL THEN
    SELECT tenant_id INTO NEW.tenant_id FROM suppliers WHERE id = NEW.supplier_id;
  ELSIF NEW.warehouse_id IS NOT NULL THEN
    SELECT tenant_id INTO NEW.tenant_id FROM warehouses WHERE id = NEW.warehouse_id;
  ELSIF NEW.customer_id IS NOT NULL THEN
    SELECT tenant_id INTO NEW.tenant_id FROM customers WHERE id = NEW.customer_id;
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- bank_accounts has no tenant_id column (migration 038 never gave it one), so it has no trigger
-- to rebuild here - only addresses/contacts/tax_registrations need their trigger recreated.
DROP TRIGGER trg_addresses_sync_tenant ON addresses;
CREATE TRIGGER trg_addresses_sync_tenant
  BEFORE INSERT OR UPDATE OF organization_id, branch_id, supplier_id, warehouse_id, customer_id ON addresses
  FOR EACH ROW EXECUTE FUNCTION sync_owner_tenant_id();

DROP TRIGGER trg_contacts_sync_tenant ON contacts;
CREATE TRIGGER trg_contacts_sync_tenant
  BEFORE INSERT OR UPDATE OF organization_id, branch_id, supplier_id, warehouse_id, customer_id ON contacts
  FOR EACH ROW EXECUTE FUNCTION sync_owner_tenant_id();

DROP TRIGGER trg_tax_registrations_sync_tenant ON tax_registrations;
CREATE TRIGGER trg_tax_registrations_sync_tenant
  BEFORE INSERT OR UPDATE OF organization_id, branch_id, supplier_id, customer_id ON tax_registrations
  FOR EACH ROW EXECUTE FUNCTION sync_owner_tenant_id();
