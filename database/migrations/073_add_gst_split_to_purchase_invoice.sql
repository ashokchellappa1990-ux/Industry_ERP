-- Adds a real CGST/SGST/IGST split to Purchase Invoice posting (previously a single consolidated
-- "GST Input Credit" line) and a purchase_invoice_items table carrying that split per line, plus
-- separates Freight/Other Charges/Round Off out of the single "Purchase / GRN Clearing" line into
-- their own Chart of Accounts heads (the accounts themselves are lazily seeded by
-- accounting.queries.ts's ensureChartOfAccounts - no schema change needed there, chart_of_accounts
-- is already a generic code/name/type table).
--
-- Place of supply is resolved once per invoice (not per line) by comparing the supplier's GSTIN
-- state code against the receiving branch's GSTIN (falling back to the organization's GSTIN) -
-- same state means CGST+SGST, different state means IGST. The resolved GSTINs and the intra/
-- inter-state decision are snapshotted onto the invoice header for audit purposes, since GST
-- registrations can change after the fact but the posting must stay pinned to what was true when
-- posted.

ALTER TABLE purchase_invoices
  ADD COLUMN supplier_gstin VARCHAR(15),
  ADD COLUMN recipient_gstin VARCHAR(15),
  ADD COLUMN is_intra_state BOOLEAN,
  ADD COLUMN cgst_amount NUMERIC(14, 2) NOT NULL DEFAULT 0,
  ADD COLUMN sgst_amount NUMERIC(14, 2) NOT NULL DEFAULT 0,
  ADD COLUMN igst_amount NUMERIC(14, 2) NOT NULL DEFAULT 0;

ALTER TABLE purchase_invoices
  ALTER COLUMN supplier_gstin SET NOT NULL,
  ALTER COLUMN recipient_gstin SET NOT NULL,
  ALTER COLUMN is_intra_state SET NOT NULL,
  ALTER COLUMN cgst_amount DROP DEFAULT,
  ALTER COLUMN sgst_amount DROP DEFAULT,
  ALTER COLUMN igst_amount DROP DEFAULT;

ALTER TABLE purchase_invoices
  ADD CONSTRAINT ck_purchase_invoices_gst_amounts CHECK (cgst_amount >= 0 AND sgst_amount >= 0 AND igst_amount >= 0),
  ADD CONSTRAINT ck_purchase_invoices_gst_exclusive CHECK ((cgst_amount = 0 AND sgst_amount = 0) OR igst_amount = 0),
  ADD CONSTRAINT ck_purchase_invoices_gst_sum CHECK (tax_amount = cgst_amount + sgst_amount + igst_amount);

COMMENT ON COLUMN purchase_invoices.supplier_gstin IS 'Supplier''s GSTIN at post time, snapshotted for audit - a later change to the Supplier master does not retroactively change an already-posted invoice''s tax split.';
COMMENT ON COLUMN purchase_invoices.recipient_gstin IS 'The receiving branch''s GSTIN at post time, falling back to the organization''s GSTIN if the branch has none on file.';
COMMENT ON COLUMN purchase_invoices.is_intra_state IS 'TRUE when supplier_gstin and recipient_gstin share the same two-digit GST state code (CGST+SGST posted); FALSE otherwise (IGST posted).';

-- Line-level detail mirroring grn_items, with the GST split applied uniformly per the invoice's
-- single place-of-supply decision. grn_item_id is UNIQUE: a GRN line can be invoiced at most once,
-- same as the GRN itself (UNIQUE grn_id on purchase_invoices).
CREATE TABLE purchase_invoice_items (
  id BIGSERIAL,
  purchase_invoice_id BIGINT NOT NULL,
  grn_item_id BIGINT NOT NULL,
  item_id BIGINT NOT NULL,
  quantity NUMERIC(14, 3) NOT NULL,
  uom_id BIGINT,
  purchase_rate NUMERIC(12, 2) NOT NULL,
  line_amount NUMERIC(14, 2) NOT NULL,
  tax_percent NUMERIC(5, 2) NOT NULL DEFAULT 0,
  cgst_percent NUMERIC(5, 2) NOT NULL DEFAULT 0,
  cgst_amount NUMERIC(14, 2) NOT NULL DEFAULT 0,
  sgst_percent NUMERIC(5, 2) NOT NULL DEFAULT 0,
  sgst_amount NUMERIC(14, 2) NOT NULL DEFAULT 0,
  igst_percent NUMERIC(5, 2) NOT NULL DEFAULT 0,
  igst_amount NUMERIC(14, 2) NOT NULL DEFAULT 0,
  line_tax_amount NUMERIC(14, 2) NOT NULL,
  line_total NUMERIC(14, 2) NOT NULL,
  line_order SMALLINT NOT NULL DEFAULT 1,
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT pk_purchase_invoice_items PRIMARY KEY (id),
  CONSTRAINT uq_purchase_invoice_items_grn_item UNIQUE (grn_item_id),
  CONSTRAINT ck_purchase_invoice_items_quantity CHECK (quantity >= 0),
  CONSTRAINT ck_purchase_invoice_items_amounts CHECK (
    line_amount >= 0 AND cgst_amount >= 0 AND sgst_amount >= 0 AND igst_amount >= 0 AND line_tax_amount >= 0 AND line_total >= 0
  ),
  CONSTRAINT ck_purchase_invoice_items_gst_exclusive CHECK ((cgst_amount = 0 AND sgst_amount = 0) OR igst_amount = 0),
  CONSTRAINT ck_purchase_invoice_items_gst_sum CHECK (line_tax_amount = cgst_amount + sgst_amount + igst_amount),
  CONSTRAINT fk_purchase_invoice_items_purchase_invoice FOREIGN KEY (purchase_invoice_id) REFERENCES purchase_invoices (id) ON DELETE CASCADE,
  CONSTRAINT fk_purchase_invoice_items_grn_item FOREIGN KEY (grn_item_id) REFERENCES grn_items (id) ON DELETE RESTRICT,
  CONSTRAINT fk_purchase_invoice_items_item FOREIGN KEY (item_id) REFERENCES items (id) ON DELETE RESTRICT,
  CONSTRAINT fk_purchase_invoice_items_uom FOREIGN KEY (uom_id) REFERENCES common_masters (id) ON DELETE RESTRICT
);

COMMENT ON TABLE purchase_invoice_items IS 'Line-level snapshot of the GRN items being invoiced, with the invoice''s single place-of-supply decision applied to every line''s tax split (CGST+SGST or IGST, never both).';

CREATE INDEX idx_purchase_invoice_items_purchase_invoice_id ON purchase_invoice_items (purchase_invoice_id);
CREATE INDEX idx_purchase_invoice_items_item_id ON purchase_invoice_items (item_id);

-- Read-only Chart of Accounts master page (Masters section) - VIEW only, no CREATE/EDIT: the
-- accounts themselves stay system-managed (lazily seeded per organization by
-- accounting.queries.ts), this just gives visibility into what's already posted against.
INSERT INTO permissions (module_code, module_name, action_code, action_name, display_order) VALUES
  ('CHART_OF_ACCOUNTS', 'Chart of Accounts', 'VIEW', 'View', 1)
ON CONFLICT (module_code, action_code) DO NOTHING;

INSERT INTO role_permissions (role_id, permission_id)
SELECT r.id, p.id
FROM roles r
CROSS JOIN permissions p
WHERE r.role_code IN ('ADMIN', 'MEMBER')
  AND p.module_code = 'CHART_OF_ACCOUNTS'
ON CONFLICT (role_id, permission_id) DO NOTHING;
