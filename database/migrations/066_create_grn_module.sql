-- Goods Receipt Note (GRN): records raw material actually received from a supplier, either
-- entered from scratch ("Without PO") or generated from a completed inbound (RAW_MATERIAL) Gate
-- Entry that already has both weighments recorded. See AGENTS.md rule #8: the pasted functional
-- spec this module is based on assumes several things that do not exist anywhere in this codebase
-- yet and are intentionally deferred to a later milestone, not silently dropped:
--   - "With PO" (Purchase Order linked) GRN creation - supplier_po_no below is a free-text
--     reference only, there is no Purchase Order module/FK to link to yet.
--   - Any Inventory stock/lot/serial ledger posting on Post - there is no Inventory module.
--   - Any double-entry Accounting/GL journal, "GRN Clearing" vs "Accounts Payable" split, or a
--     Payable Management module - there is no Accounting module.
--   - Auto-creation of a Purchase Invoice on Post - there is no Purchase Invoice module.
--   - QR code generation/printing per line.
--   - Batch/Mfg-date/Expiry/Serial-number capture - items has no such tracking flags yet.
--   - A Supplier Product Price master (and its "70% of MRP" purchase-rate fallback heuristic) -
--     purchase_rate below is always a plain user-entered amount.
--   - A Transit Pass sub-section (reference no./qty-in-ton/value) - no such configuration exists.
--   - A "Purchase Configuration"/"POS Configuration" settings module and all of the field-
--     visibility toggles that depend on it (truck-weight-based GRN flag, autoCreatePiDuringGrn,
--     line-wise vs whole-invoice GST mode, tax inclusive/exclusive, weighbridge "Fetch Weight").
-- Because none of those exist, the GRN lifecycle here is a simple DRAFT -> POSTED -> CANCELLED
-- status flag with nothing further to reverse - Post/Cancel do not touch any other module's data.
--
-- Warehouse reuses the app's real, already-multi-tenant Warehouse Master (warehouses table)
-- rather than the spec's hardcoded demo list ("Main Store/Warehouse A/Cold Storage/Back Office").
--
-- The Gate-Entry-sourced flow's weighment figures (tare/gross/net weight, net weight as per bill,
-- weight slip ref. no., the single raw-material item) are copied in at creation time from
-- first_weighments/second_weighments for that gate entry - see grn.service.ts. The "one GRN per
-- gate entry" invariant mirrors first_weighments/second_weighments' own uq_..._gate_entry pattern
-- (UNIQUE gate_entry_id here) rather than a separate back-link column on gate_entries, avoiding a
-- circular FK between the two tables for the same guarantee.
--
-- branch_id is NOT NULL, same reasoning as gate_entries: receiving goods is a real physical event
-- at exactly one branch, never organization-wide.

CREATE TABLE grns (
  id BIGSERIAL,
  organization_id BIGINT NOT NULL,
  tenant_id BIGINT NOT NULL,
  branch_id BIGINT NOT NULL,
  source_type VARCHAR(20) NOT NULL,
  gate_entry_id BIGINT,
  grn_no VARCHAR(40) NOT NULL,
  grn_date TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  supplier_id BIGINT NOT NULL,
  warehouse_id BIGINT NOT NULL,
  supplier_invoice_no VARCHAR(60),
  supplier_invoice_date DATE,
  supplier_po_no VARCHAR(60),
  supplier_invoice_value NUMERIC(14, 2),
  weight_slip_ref_number VARCHAR(60),
  tare_weight NUMERIC(10, 3),
  gross_weight NUMERIC(10, 3),
  net_weight NUMERIC(10, 3),
  net_weight_as_per_bill NUMERIC(10, 3),
  vehicle_id BIGINT,
  transport_company_id BIGINT,
  lr_docket_no VARCHAR(60),
  eway_bill_no VARCHAR(30),
  freight_amount NUMERIC(12, 2) NOT NULL DEFAULT 0,
  freight_paid_by VARCHAR(20),
  payment_status VARCHAR(20) NOT NULL DEFAULT 'UNPAID',
  amount_paid NUMERIC(14, 2) NOT NULL DEFAULT 0,
  payment_mode VARCHAR(30),
  payment_reference VARCHAR(60),
  payment_date DATE,
  payment_terms VARCHAR(100),
  credit_days SMALLINT,
  payment_due_date DATE,
  subtotal_amount NUMERIC(14, 2) NOT NULL DEFAULT 0,
  tax_amount NUMERIC(14, 2) NOT NULL DEFAULT 0,
  other_charges NUMERIC(12, 2) NOT NULL DEFAULT 0,
  round_off NUMERIC(8, 2) NOT NULL DEFAULT 0,
  grand_total NUMERIC(14, 2) NOT NULL DEFAULT 0,
  notes VARCHAR(1000),
  grn_status VARCHAR(20) NOT NULL DEFAULT 'DRAFT',
  application_type VARCHAR(10) NOT NULL DEFAULT 'WEB',
  created_by BIGINT,
  updated_by BIGINT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT pk_grns PRIMARY KEY (id),
  CONSTRAINT uq_grns_org_grn_no UNIQUE (organization_id, grn_no),
  CONSTRAINT uq_grns_gate_entry UNIQUE (gate_entry_id),
  CONSTRAINT ck_grns_source_type CHECK (source_type IN ('MANUAL', 'GATE_ENTRY')),
  CONSTRAINT ck_grns_gate_entry_requires_source CHECK ((source_type = 'GATE_ENTRY') = (gate_entry_id IS NOT NULL)),
  CONSTRAINT ck_grns_status CHECK (grn_status IN ('DRAFT', 'POSTED', 'CANCELLED')),
  CONSTRAINT ck_grns_payment_status CHECK (payment_status IN ('UNPAID', 'PARTIAL', 'PAID')),
  CONSTRAINT ck_grns_freight_paid_by CHECK (freight_paid_by IS NULL OR freight_paid_by IN ('SUPPLIER', 'SELF')),
  CONSTRAINT ck_grns_application_type CHECK (application_type IN ('WEB', 'MOBILE')),
  CONSTRAINT ck_grns_tare_weight CHECK (tare_weight IS NULL OR tare_weight >= 0),
  CONSTRAINT ck_grns_gross_weight CHECK (gross_weight IS NULL OR gross_weight >= 0),
  CONSTRAINT ck_grns_net_weight CHECK (net_weight IS NULL OR net_weight >= 0),
  CONSTRAINT ck_grns_net_weight_as_per_bill CHECK (net_weight_as_per_bill IS NULL OR net_weight_as_per_bill >= 0),
  CONSTRAINT ck_grns_freight_amount CHECK (freight_amount >= 0),
  CONSTRAINT ck_grns_amount_paid CHECK (amount_paid >= 0),
  CONSTRAINT ck_grns_credit_days CHECK (credit_days IS NULL OR credit_days >= 0),
  CONSTRAINT ck_grns_subtotal_amount CHECK (subtotal_amount >= 0),
  CONSTRAINT ck_grns_tax_amount CHECK (tax_amount >= 0),
  CONSTRAINT ck_grns_other_charges CHECK (other_charges >= 0),
  CONSTRAINT ck_grns_grand_total CHECK (grand_total >= 0),
  CONSTRAINT fk_grns_organization FOREIGN KEY (organization_id) REFERENCES organizations (id) ON DELETE RESTRICT,
  CONSTRAINT fk_grns_tenant FOREIGN KEY (tenant_id) REFERENCES tenants (id) ON DELETE RESTRICT,
  CONSTRAINT fk_grns_branch FOREIGN KEY (branch_id) REFERENCES branches (id) ON DELETE RESTRICT,
  CONSTRAINT fk_grns_gate_entry FOREIGN KEY (gate_entry_id) REFERENCES gate_entries (id) ON DELETE RESTRICT,
  CONSTRAINT fk_grns_supplier FOREIGN KEY (supplier_id) REFERENCES suppliers (id) ON DELETE RESTRICT,
  CONSTRAINT fk_grns_warehouse FOREIGN KEY (warehouse_id) REFERENCES warehouses (id) ON DELETE RESTRICT,
  CONSTRAINT fk_grns_vehicle FOREIGN KEY (vehicle_id) REFERENCES vehicles (id) ON DELETE RESTRICT,
  CONSTRAINT fk_grns_transport_company FOREIGN KEY (transport_company_id) REFERENCES transport_companies (id) ON DELETE RESTRICT,
  CONSTRAINT fk_grns_created_by FOREIGN KEY (created_by) REFERENCES users (id) ON DELETE SET NULL,
  CONSTRAINT fk_grns_updated_by FOREIGN KEY (updated_by) REFERENCES users (id) ON DELETE SET NULL
);

COMMENT ON TABLE grns IS 'Goods Receipt Note - raw material actually received from a supplier, entered manually or generated from a completed inbound Gate Entry. "With PO" creation, Inventory posting, Accounting/Payable entries, Purchase Invoice auto-creation, QR codes, batch/serial capture, Supplier Product Price and Transit Pass are all deferred (AGENTS.md rule #8) - see migration header.';
COMMENT ON COLUMN grns.gate_entry_id IS 'Set only when source_type = GATE_ENTRY. UNIQUE so a gate entry can be converted into at most one GRN, mirroring first_weighments/second_weighments'' own one-row-per-gate-entry constraint.';
COMMENT ON COLUMN grns.supplier_po_no IS 'Free-text reference only - there is no Purchase Order module to link to yet (the "With PO" flow is deferred).';
COMMENT ON COLUMN grns.weight_slip_ref_number IS 'Copied from the gate entry''s first_weighments row when source_type = GATE_ENTRY; always NULL for a manual GRN.';
COMMENT ON COLUMN grns.tare_weight IS 'Copied from second_weighments.tare_weight when source_type = GATE_ENTRY; always NULL for a manual GRN.';
COMMENT ON COLUMN grns.gross_weight IS 'Copied from first_weighments.gross_weight when source_type = GATE_ENTRY; always NULL for a manual GRN.';
COMMENT ON COLUMN grns.net_weight IS 'Copied from second_weighments.net_weight (server-computed there as |gross-tare|) when source_type = GATE_ENTRY; always NULL for a manual GRN.';
COMMENT ON COLUMN grns.net_weight_as_per_bill IS 'Copied from first_weighments.supplier_slip_net_weight when source_type = GATE_ENTRY; always NULL for a manual GRN.';
COMMENT ON COLUMN grns.subtotal_amount IS 'Server-computed sum of grn_items.line_amount - never accepted from the client (AGENTS.md rule #1).';
COMMENT ON COLUMN grns.tax_amount IS 'Server-computed sum of grn_items.line_tax_amount - never accepted from the client (AGENTS.md rule #1).';
COMMENT ON COLUMN grns.grand_total IS 'Server-computed: subtotal_amount + tax_amount + freight_amount + other_charges + round_off - never accepted from the client (AGENTS.md rule #1).';
COMMENT ON COLUMN grns.supplier_invoice_value IS 'Manually entered by the user for comparison against grand_total; the UI warns (does not block) on a mismatch greater than 0.5.';
COMMENT ON COLUMN grns.freight_paid_by IS 'Only meaningful when freight_amount > 0; the UI disables and clears both fields when the selected vehicle''s owner_type is Own.';

CREATE INDEX idx_grns_organization_id ON grns (organization_id);
CREATE INDEX idx_grns_tenant_id ON grns (tenant_id);
CREATE INDEX idx_grns_branch_id ON grns (branch_id);
CREATE INDEX idx_grns_supplier_id ON grns (supplier_id);
CREATE INDEX idx_grns_warehouse_id ON grns (warehouse_id);
CREATE INDEX idx_grns_vehicle_id ON grns (vehicle_id);
CREATE INDEX idx_grns_transport_company_id ON grns (transport_company_id);
CREATE INDEX idx_grns_status ON grns (grn_status);
CREATE INDEX idx_grns_org_grn_date ON grns (organization_id, grn_date DESC);

CREATE OR REPLACE FUNCTION sync_grn_tenant_id()
RETURNS TRIGGER AS $$
BEGIN
  SELECT tenant_id INTO NEW.tenant_id FROM organizations WHERE id = NEW.organization_id;

  IF NEW.tenant_id IS NULL THEN
    RAISE EXCEPTION 'organization % does not exist', NEW.organization_id;
  END IF;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_grns_sync_tenant
  BEFORE INSERT OR UPDATE OF organization_id ON grns
  FOR EACH ROW
  EXECUTE FUNCTION sync_grn_tenant_id();

-- Item lines. quantity/purchase_rate/tax_percent are the only user-entered amounts; line_amount/
-- line_tax_amount/line_total are always server-recomputed from them (AGENTS.md rule #1).
CREATE TABLE grn_items (
  id BIGSERIAL,
  grn_id BIGINT NOT NULL,
  item_id BIGINT NOT NULL,
  quantity NUMERIC(14, 3) NOT NULL,
  uom_id BIGINT,
  purchase_rate NUMERIC(12, 2) NOT NULL,
  tax_percent NUMERIC(5, 2) NOT NULL DEFAULT 0,
  line_amount NUMERIC(14, 2) NOT NULL,
  line_tax_amount NUMERIC(14, 2) NOT NULL,
  line_total NUMERIC(14, 2) NOT NULL,
  line_order SMALLINT NOT NULL DEFAULT 1,
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT pk_grn_items PRIMARY KEY (id),
  CONSTRAINT ck_grn_items_quantity CHECK (quantity >= 0),
  CONSTRAINT ck_grn_items_purchase_rate CHECK (purchase_rate >= 0),
  CONSTRAINT ck_grn_items_tax_percent CHECK (tax_percent >= 0 AND tax_percent <= 100),
  CONSTRAINT ck_grn_items_line_amount CHECK (line_amount >= 0),
  CONSTRAINT ck_grn_items_line_tax_amount CHECK (line_tax_amount >= 0),
  CONSTRAINT ck_grn_items_line_total CHECK (line_total >= 0),
  CONSTRAINT fk_grn_items_grn FOREIGN KEY (grn_id) REFERENCES grns (id) ON DELETE CASCADE,
  CONSTRAINT fk_grn_items_item FOREIGN KEY (item_id) REFERENCES items (id) ON DELETE RESTRICT,
  CONSTRAINT fk_grn_items_uom FOREIGN KEY (uom_id) REFERENCES common_masters (id) ON DELETE RESTRICT
);

COMMENT ON TABLE grn_items IS 'GRN line items. tax_percent defaults from items.gst_rate_percent at entry time but is editable per line; line_amount/line_tax_amount/line_total are always server-recomputed, never trusted from the client.';

CREATE INDEX idx_grn_items_grn_id ON grn_items (grn_id);
CREATE INDEX idx_grn_items_item_id ON grn_items (item_id);

-- Audit trail, same pattern as gate_entry_audit_log.
CREATE TABLE grn_audit_log (
  id BIGSERIAL,
  grn_id BIGINT NOT NULL,
  action VARCHAR(30) NOT NULL,
  previous_status VARCHAR(20),
  new_status VARCHAR(20),
  performed_by BIGINT,
  performed_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  remarks VARCHAR(500),
  application_type VARCHAR(10) NOT NULL DEFAULT 'WEB',
  CONSTRAINT pk_grn_audit_log PRIMARY KEY (id),
  CONSTRAINT ck_grn_audit_log_action CHECK (action IN ('CREATED', 'UPDATED', 'POSTED', 'CANCELLED')),
  CONSTRAINT ck_grn_audit_log_application_type CHECK (application_type IN ('WEB', 'MOBILE')),
  CONSTRAINT fk_grn_audit_log_grn FOREIGN KEY (grn_id) REFERENCES grns (id) ON DELETE CASCADE,
  CONSTRAINT fk_grn_audit_log_performed_by FOREIGN KEY (performed_by) REFERENCES users (id) ON DELETE SET NULL
);

COMMENT ON TABLE grn_audit_log IS 'Activity history for a GRN - who did what and when. Written in the same transaction as the change itself.';

CREATE INDEX idx_grn_audit_log_grn_id ON grn_audit_log (grn_id);
CREATE INDEX idx_grn_audit_log_performed_at ON grn_audit_log (performed_at);

INSERT INTO permissions (module_code, module_name, action_code, action_name, display_order) VALUES
  ('GOODS_RECEIPT_NOTE', 'Goods Receipt Note', 'VIEW', 'View', 1),
  ('GOODS_RECEIPT_NOTE', 'Goods Receipt Note', 'CREATE', 'Create', 2),
  ('GOODS_RECEIPT_NOTE', 'Goods Receipt Note', 'EDIT', 'Edit', 3),
  ('GOODS_RECEIPT_NOTE', 'Goods Receipt Note', 'STATUS_TOGGLE', 'Activate/Deactivate', 4)
ON CONFLICT (module_code, action_code) DO NOTHING;

INSERT INTO role_permissions (role_id, permission_id)
SELECT r.id, p.id
FROM roles r
CROSS JOIN permissions p
WHERE r.role_code = 'ADMIN'
  AND p.module_code = 'GOODS_RECEIPT_NOTE'
ON CONFLICT (role_id, permission_id) DO NOTHING;

INSERT INTO role_permissions (role_id, permission_id)
SELECT r.id, p.id
FROM roles r
CROSS JOIN permissions p
WHERE r.role_code = 'MEMBER'
  AND p.module_code = 'GOODS_RECEIPT_NOTE'
  AND p.action_code = 'VIEW'
ON CONFLICT (role_id, permission_id) DO NOTHING;
