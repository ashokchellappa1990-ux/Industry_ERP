-- Foundation for real double-entry accounting postings (AGENTS.md rule #8: this is what starts
-- the Accounting milestone the grns table's own migration header explicitly deferred - "there is
-- no double-entry Accounting/GL journal... no Accounting module"). This module has no HTTP
-- surface of its own - it is a pure internal posting engine other modules (starting with
-- purchase-invoice) call through accounting.service.ts, never directly against its repository
-- (AGENTS.md rule #5).
--
-- chart_of_accounts holds a small, fixed, system-defined set of control accounts per organization
-- (no admin UI to add/edit accounts in this milestone - lazily get-or-created by
-- accounting.service.ts, same convention as general_settings/purchase_configs). journal_entries +
-- journal_entry_lines are a generic balanced (debit = credit) ledger - "GST input credit" and
-- "supplier payable" postings are simply the correctly-tagged lines within the same journal entry
-- (the payable line carries a supplier_id subledger tag), not separate physical ledger tables, so
-- this same engine can be reused by future modules (sales invoices, payments) without a redesign.

CREATE TABLE chart_of_accounts (
  id BIGSERIAL,
  organization_id BIGINT NOT NULL,
  tenant_id BIGINT NOT NULL,
  account_code VARCHAR(40) NOT NULL,
  account_name VARCHAR(100) NOT NULL,
  account_type VARCHAR(20) NOT NULL,
  is_system_account BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT pk_chart_of_accounts PRIMARY KEY (id),
  CONSTRAINT uq_chart_of_accounts_org_code UNIQUE (organization_id, account_code),
  CONSTRAINT ck_chart_of_accounts_account_type CHECK (account_type IN ('ASSET', 'LIABILITY', 'EXPENSE')),
  CONSTRAINT fk_chart_of_accounts_organization FOREIGN KEY (organization_id) REFERENCES organizations (id) ON DELETE RESTRICT,
  CONSTRAINT fk_chart_of_accounts_tenant FOREIGN KEY (tenant_id) REFERENCES tenants (id) ON DELETE RESTRICT
);

COMMENT ON TABLE chart_of_accounts IS 'A small, fixed, system-defined set of control accounts per organization (PURCHASE_GRN_CLEARING / GST_INPUT_CREDIT / ACCOUNTS_PAYABLE_TRADE_CREDITORS as of this milestone) - lazily get-or-created by accounting.service.ts. No Chart-of-Accounts admin UI yet.';

CREATE INDEX idx_chart_of_accounts_organization_id ON chart_of_accounts (organization_id);
CREATE INDEX idx_chart_of_accounts_tenant_id ON chart_of_accounts (tenant_id);

CREATE OR REPLACE FUNCTION sync_chart_of_accounts_tenant_id()
RETURNS TRIGGER AS $$
BEGIN
  SELECT tenant_id INTO NEW.tenant_id FROM organizations WHERE id = NEW.organization_id;

  IF NEW.tenant_id IS NULL THEN
    RAISE EXCEPTION 'organization % does not exist', NEW.organization_id;
  END IF;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_chart_of_accounts_sync_tenant
  BEFORE INSERT OR UPDATE OF organization_id ON chart_of_accounts
  FOR EACH ROW
  EXECUTE FUNCTION sync_chart_of_accounts_tenant_id();

CREATE TABLE journal_entries (
  id BIGSERIAL,
  organization_id BIGINT NOT NULL,
  tenant_id BIGINT NOT NULL,
  branch_id BIGINT NOT NULL,
  entry_date TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  source_module VARCHAR(40) NOT NULL,
  source_reference_id BIGINT,
  reference_no VARCHAR(40),
  narration VARCHAR(300),
  is_reversal BOOLEAN NOT NULL DEFAULT FALSE,
  reverses_journal_entry_id BIGINT,
  created_by BIGINT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT pk_journal_entries PRIMARY KEY (id),
  CONSTRAINT fk_journal_entries_organization FOREIGN KEY (organization_id) REFERENCES organizations (id) ON DELETE RESTRICT,
  CONSTRAINT fk_journal_entries_tenant FOREIGN KEY (tenant_id) REFERENCES tenants (id) ON DELETE RESTRICT,
  CONSTRAINT fk_journal_entries_branch FOREIGN KEY (branch_id) REFERENCES branches (id) ON DELETE RESTRICT,
  CONSTRAINT fk_journal_entries_reverses FOREIGN KEY (reverses_journal_entry_id) REFERENCES journal_entries (id) ON DELETE RESTRICT,
  CONSTRAINT fk_journal_entries_created_by FOREIGN KEY (created_by) REFERENCES users (id) ON DELETE SET NULL
);

COMMENT ON TABLE journal_entries IS 'Header of one balanced (sum debit = sum credit, enforced in accounting.service.ts before insert, not a DB constraint since it is cross-row) double-entry posting. source_module/source_reference_id point back at whatever posted it (e.g. PURCHASE_INVOICE / purchase_invoices.id); reverses_journal_entry_id links a reversal entry back to the original it undoes.';
COMMENT ON COLUMN journal_entries.source_reference_id IS 'Polymorphic - which table it refers to is determined by source_module. No FK (the referenced table varies by source_module).';

CREATE INDEX idx_journal_entries_organization_id ON journal_entries (organization_id);
CREATE INDEX idx_journal_entries_tenant_id ON journal_entries (tenant_id);
CREATE INDEX idx_journal_entries_branch_id ON journal_entries (branch_id);
CREATE INDEX idx_journal_entries_source ON journal_entries (source_module, source_reference_id);

CREATE OR REPLACE FUNCTION sync_journal_entries_tenant_id()
RETURNS TRIGGER AS $$
BEGIN
  SELECT tenant_id INTO NEW.tenant_id FROM organizations WHERE id = NEW.organization_id;

  IF NEW.tenant_id IS NULL THEN
    RAISE EXCEPTION 'organization % does not exist', NEW.organization_id;
  END IF;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_journal_entries_sync_tenant
  BEFORE INSERT OR UPDATE OF organization_id ON journal_entries
  FOR EACH ROW
  EXECUTE FUNCTION sync_journal_entries_tenant_id();

CREATE TABLE journal_entry_lines (
  id BIGSERIAL,
  journal_entry_id BIGINT NOT NULL,
  line_order SMALLINT NOT NULL,
  account_id BIGINT NOT NULL,
  debit_amount NUMERIC(14, 2) NOT NULL DEFAULT 0,
  credit_amount NUMERIC(14, 2) NOT NULL DEFAULT 0,
  supplier_id BIGINT,
  description VARCHAR(200),
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT pk_journal_entry_lines PRIMARY KEY (id),
  CONSTRAINT ck_journal_entry_lines_amounts CHECK (
    debit_amount >= 0 AND credit_amount >= 0
    AND NOT (debit_amount > 0 AND credit_amount > 0)
    AND (debit_amount > 0 OR credit_amount > 0)
  ),
  CONSTRAINT fk_journal_entry_lines_journal_entry FOREIGN KEY (journal_entry_id) REFERENCES journal_entries (id) ON DELETE CASCADE,
  CONSTRAINT fk_journal_entry_lines_account FOREIGN KEY (account_id) REFERENCES chart_of_accounts (id) ON DELETE RESTRICT,
  CONSTRAINT fk_journal_entry_lines_supplier FOREIGN KEY (supplier_id) REFERENCES suppliers (id) ON DELETE RESTRICT
);

COMMENT ON TABLE journal_entry_lines IS 'One debit-or-credit line of a journal entry. supplier_id is the subledger dimension for an Accounts Payable control-account line (lets a supplier''s outstanding payable be queried by summing their tagged lines) - NULL on every other line.';

CREATE INDEX idx_journal_entry_lines_journal_entry_id ON journal_entry_lines (journal_entry_id);
CREATE INDEX idx_journal_entry_lines_account_id ON journal_entry_lines (account_id);
CREATE INDEX idx_journal_entry_lines_supplier_id ON journal_entry_lines (supplier_id);
