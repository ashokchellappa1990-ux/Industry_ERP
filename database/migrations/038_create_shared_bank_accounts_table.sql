-- Merges branch_bank_accounts and supplier_bank_accounts into one shared bank_accounts table
-- (owned by exactly one of a branch or a supplier), following the same shared-table pattern
-- introduced in migration 036 for addresses/contacts/tax_registrations. The two tables were
-- identical in structure except for their owner column name.
--
-- Known deviation: "owner" is modelled as two nullable foreign keys (branch_id, supplier_id)
-- with a CHECK enforcing exactly one is set, rather than a single generic owner_type/owner_id
-- pair - this keeps real FK constraints (and ON DELETE CASCADE) against both possible parents
-- instead of giving up referential integrity.

CREATE TABLE bank_accounts (
  id BIGSERIAL,
  branch_id BIGINT REFERENCES branches(id) ON DELETE CASCADE,
  supplier_id BIGINT REFERENCES suppliers(id) ON DELETE CASCADE,
  bank_name VARCHAR(150) NOT NULL,
  bank_branch_name VARCHAR(150) NOT NULL,
  account_holder_name VARCHAR(150) NOT NULL,
  account_number VARCHAR(34) NOT NULL,
  account_number_last4 VARCHAR(4) NOT NULL,
  account_type_id BIGINT NOT NULL REFERENCES common_masters(id) ON DELETE RESTRICT,
  ifsc_code VARCHAR(11),
  swift_code VARCHAR(11),
  micr_code VARCHAR(9),
  bank_address VARCHAR(250),
  country_code VARCHAR(2) NOT NULL REFERENCES countries(iso2) ON DELETE RESTRICT,
  currency_code VARCHAR(3) NOT NULL,
  account_purpose_id BIGINT NOT NULL REFERENCES common_masters(id) ON DELETE RESTRICT,
  is_primary_account BOOLEAN NOT NULL DEFAULT false,
  account_status VARCHAR(20) NOT NULL DEFAULT 'active',
  remarks VARCHAR(500),
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT pk_bank_accounts PRIMARY KEY (id),
  CONSTRAINT ck_bank_accounts_owner CHECK (
    (CASE WHEN branch_id IS NOT NULL THEN 1 ELSE 0 END) +
    (CASE WHEN supplier_id IS NOT NULL THEN 1 ELSE 0 END) = 1
  ),
  CONSTRAINT ck_bank_accounts_status CHECK (account_status IN ('active', 'inactive'))
);

CREATE INDEX idx_bank_accounts_branch_id ON bank_accounts(branch_id);
CREATE INDEX idx_bank_accounts_supplier_id ON bank_accounts(supplier_id);
CREATE INDEX idx_bank_accounts_account_type_id ON bank_accounts(account_type_id);
CREATE INDEX idx_bank_accounts_country_code ON bank_accounts(country_code);
CREATE INDEX idx_bank_accounts_purpose_id ON bank_accounts(account_purpose_id);

-- "Identity" (bank + account number) must be unique within each owner, checked separately per
-- owner type: a single unique index across both nullable owner columns would never match, since
-- one of branch_id/supplier_id is always NULL on every row.
CREATE UNIQUE INDEX uq_bank_accounts_branch_identity ON bank_accounts(branch_id, bank_name, account_number) WHERE branch_id IS NOT NULL;
CREATE UNIQUE INDEX uq_bank_accounts_supplier_identity ON bank_accounts(supplier_id, bank_name, account_number) WHERE supplier_id IS NOT NULL;

-- Only one primary account per currency/purpose, enforced separately per owner type for the
-- same reason as above.
CREATE UNIQUE INDEX uq_bank_accounts_branch_primary ON bank_accounts(branch_id, currency_code, account_purpose_id) WHERE is_primary_account AND branch_id IS NOT NULL;
CREATE UNIQUE INDEX uq_bank_accounts_supplier_primary ON bank_accounts(supplier_id, currency_code, account_purpose_id) WHERE is_primary_account AND supplier_id IS NOT NULL;

-- Migrate existing data from the two owner-specific tables.
INSERT INTO bank_accounts (
  branch_id, bank_name, bank_branch_name, account_holder_name, account_number, account_number_last4,
  account_type_id, ifsc_code, swift_code, micr_code, bank_address, country_code, currency_code,
  account_purpose_id, is_primary_account, account_status, remarks, created_at, updated_at
)
SELECT branch_id, bank_name, bank_branch_name, account_holder_name, account_number, account_number_last4,
  account_type_id, ifsc_code, swift_code, micr_code, bank_address, country_code, currency_code,
  account_purpose_id, is_primary_account, account_status, remarks, created_at, updated_at
FROM branch_bank_accounts;

INSERT INTO bank_accounts (
  supplier_id, bank_name, bank_branch_name, account_holder_name, account_number, account_number_last4,
  account_type_id, ifsc_code, swift_code, micr_code, bank_address, country_code, currency_code,
  account_purpose_id, is_primary_account, account_status, remarks, created_at, updated_at
)
SELECT supplier_id, bank_name, bank_branch_name, account_holder_name, account_number, account_number_last4,
  account_type_id, ifsc_code, swift_code, micr_code, bank_address, country_code, currency_code,
  account_purpose_id, is_primary_account, account_status, remarks, created_at, updated_at
FROM supplier_bank_accounts;

-- Drop the now-superseded owner-specific tables.
DROP TABLE branch_bank_accounts;
DROP TABLE supplier_bank_accounts;
