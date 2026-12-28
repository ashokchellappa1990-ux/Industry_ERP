-- Purchase Invoice: posted from a GRN (one GRN = one Purchase Invoice - matches the request as
-- written; multi-GRN consolidated billing is a future milestone), creating the real accounting
-- postings deferred by grns' own migration header ("no double-entry Accounting/GL journal... no
-- Purchase Invoice module"). All header amounts are snapshotted from the GRN's own already-
-- server-computed totals at post time (a GRN is immutable once it leaves DRAFT, so this is just a
-- point-in-time copy, not a second source of truth). journal_entry_id is nullable only
-- transiently inside the posting transaction (purchase_invoices is inserted first to get an id,
-- then the journal entry is posted with source_reference_id = that id, then this column is set) -
-- always non-NULL by the time that transaction commits.
--
-- Once a GRN already has a purchase invoice row (even a cancelled one), a second invoice can
-- never be posted for it - UNIQUE(grn_id) mirrors grns.gate_entry_id's own plain-UNIQUE
-- precedent (migration 066) rather than a partial/active-only index, so there is no re-posting
-- after a cancellation in this milestone.

CREATE TABLE purchase_invoices (
  id BIGSERIAL,
  organization_id BIGINT NOT NULL,
  tenant_id BIGINT NOT NULL,
  branch_id BIGINT NOT NULL,
  grn_id BIGINT NOT NULL,
  supplier_id BIGINT NOT NULL,
  purchase_invoice_no VARCHAR(40) NOT NULL,
  invoice_date TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  supplier_invoice_no VARCHAR(60),
  supplier_invoice_date DATE,
  subtotal_amount NUMERIC(14, 2) NOT NULL,
  tax_amount NUMERIC(14, 2) NOT NULL,
  other_charges NUMERIC(12, 2) NOT NULL,
  round_off NUMERIC(8, 2) NOT NULL,
  grand_total NUMERIC(14, 2) NOT NULL,
  payment_due_date DATE,
  journal_entry_id BIGINT,
  invoice_status VARCHAR(20) NOT NULL DEFAULT 'POSTED',
  reversal_journal_entry_id BIGINT,
  cancelled_by BIGINT,
  cancelled_at TIMESTAMPTZ,
  cancellation_remarks VARCHAR(500),
  created_by BIGINT,
  updated_by BIGINT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT pk_purchase_invoices PRIMARY KEY (id),
  CONSTRAINT uq_purchase_invoices_grn UNIQUE (grn_id),
  CONSTRAINT uq_purchase_invoices_org_invoice_no UNIQUE (organization_id, purchase_invoice_no),
  CONSTRAINT ck_purchase_invoices_status CHECK (invoice_status IN ('POSTED', 'CANCELLED')),
  CONSTRAINT ck_purchase_invoices_subtotal_amount CHECK (subtotal_amount >= 0),
  CONSTRAINT ck_purchase_invoices_tax_amount CHECK (tax_amount >= 0),
  CONSTRAINT ck_purchase_invoices_other_charges CHECK (other_charges >= 0),
  CONSTRAINT ck_purchase_invoices_grand_total CHECK (grand_total >= 0),
  CONSTRAINT fk_purchase_invoices_organization FOREIGN KEY (organization_id) REFERENCES organizations (id) ON DELETE RESTRICT,
  CONSTRAINT fk_purchase_invoices_tenant FOREIGN KEY (tenant_id) REFERENCES tenants (id) ON DELETE RESTRICT,
  CONSTRAINT fk_purchase_invoices_branch FOREIGN KEY (branch_id) REFERENCES branches (id) ON DELETE RESTRICT,
  CONSTRAINT fk_purchase_invoices_grn FOREIGN KEY (grn_id) REFERENCES grns (id) ON DELETE RESTRICT,
  CONSTRAINT fk_purchase_invoices_supplier FOREIGN KEY (supplier_id) REFERENCES suppliers (id) ON DELETE RESTRICT,
  CONSTRAINT fk_purchase_invoices_journal_entry FOREIGN KEY (journal_entry_id) REFERENCES journal_entries (id) ON DELETE RESTRICT,
  CONSTRAINT fk_purchase_invoices_reversal_journal_entry FOREIGN KEY (reversal_journal_entry_id) REFERENCES journal_entries (id) ON DELETE RESTRICT,
  CONSTRAINT fk_purchase_invoices_cancelled_by FOREIGN KEY (cancelled_by) REFERENCES users (id) ON DELETE SET NULL,
  CONSTRAINT fk_purchase_invoices_created_by FOREIGN KEY (created_by) REFERENCES users (id) ON DELETE SET NULL,
  CONSTRAINT fk_purchase_invoices_updated_by FOREIGN KEY (updated_by) REFERENCES users (id) ON DELETE SET NULL
);

COMMENT ON TABLE purchase_invoices IS 'Posted once per GRN (UNIQUE grn_id - no re-posting after cancellation in this milestone). subtotal/tax/other_charges/round_off/grand_total are a point-in-time snapshot of the GRN''s own already-server-computed totals, not recomputed here.';
COMMENT ON COLUMN purchase_invoices.journal_entry_id IS 'The balanced journal entry this posting created. Nullable only transiently inside the posting transaction - always set by commit.';
COMMENT ON COLUMN purchase_invoices.reversal_journal_entry_id IS 'Set only when invoice_status = CANCELLED - the equal-and-opposite reversing journal entry posted by cancelGrn.';

CREATE INDEX idx_purchase_invoices_organization_id ON purchase_invoices (organization_id);
CREATE INDEX idx_purchase_invoices_tenant_id ON purchase_invoices (tenant_id);
CREATE INDEX idx_purchase_invoices_branch_id ON purchase_invoices (branch_id);
CREATE INDEX idx_purchase_invoices_supplier_id ON purchase_invoices (supplier_id);
CREATE INDEX idx_purchase_invoices_status ON purchase_invoices (invoice_status);

CREATE OR REPLACE FUNCTION sync_purchase_invoices_tenant_id()
RETURNS TRIGGER AS $$
BEGIN
  SELECT tenant_id INTO NEW.tenant_id FROM organizations WHERE id = NEW.organization_id;

  IF NEW.tenant_id IS NULL THEN
    RAISE EXCEPTION 'organization % does not exist', NEW.organization_id;
  END IF;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_purchase_invoices_sync_tenant
  BEFORE INSERT OR UPDATE OF organization_id ON purchase_invoices
  FOR EACH ROW
  EXECUTE FUNCTION sync_purchase_invoices_tenant_id();

-- Audit trail, same pattern as grn_audit_log/gate_entry_audit_log.
CREATE TABLE purchase_invoice_audit_log (
  id BIGSERIAL,
  purchase_invoice_id BIGINT NOT NULL,
  action VARCHAR(30) NOT NULL,
  performed_by BIGINT,
  performed_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  remarks VARCHAR(500),
  application_type VARCHAR(10) NOT NULL DEFAULT 'WEB',
  CONSTRAINT pk_purchase_invoice_audit_log PRIMARY KEY (id),
  CONSTRAINT ck_purchase_invoice_audit_log_action CHECK (action IN ('POSTED', 'CANCELLED')),
  CONSTRAINT ck_purchase_invoice_audit_log_application_type CHECK (application_type IN ('WEB', 'MOBILE')),
  CONSTRAINT fk_purchase_invoice_audit_log_purchase_invoice FOREIGN KEY (purchase_invoice_id) REFERENCES purchase_invoices (id) ON DELETE CASCADE,
  CONSTRAINT fk_purchase_invoice_audit_log_performed_by FOREIGN KEY (performed_by) REFERENCES users (id) ON DELETE SET NULL
);

CREATE INDEX idx_purchase_invoice_audit_log_purchase_invoice_id ON purchase_invoice_audit_log (purchase_invoice_id);

INSERT INTO permissions (module_code, module_name, action_code, action_name, display_order) VALUES
  ('PURCHASE_INVOICE', 'Purchase Invoice', 'VIEW', 'View', 1),
  ('PURCHASE_INVOICE', 'Purchase Invoice', 'CREATE', 'Create', 2),
  ('PURCHASE_INVOICE', 'Purchase Invoice', 'EDIT', 'Edit', 3)
ON CONFLICT (module_code, action_code) DO NOTHING;

INSERT INTO role_permissions (role_id, permission_id)
SELECT r.id, p.id
FROM roles r
CROSS JOIN permissions p
WHERE r.role_code = 'ADMIN'
  AND p.module_code = 'PURCHASE_INVOICE'
ON CONFLICT (role_id, permission_id) DO NOTHING;

INSERT INTO role_permissions (role_id, permission_id)
SELECT r.id, p.id
FROM roles r
CROSS JOIN permissions p
WHERE r.role_code = 'MEMBER'
  AND p.module_code = 'PURCHASE_INVOICE'
  AND p.action_code = 'VIEW'
ON CONFLICT (role_id, permission_id) DO NOTHING;
