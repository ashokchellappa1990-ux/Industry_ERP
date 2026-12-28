-- Prevents the same supplier's invoice from being posted as a Purchase Invoice twice. Scoped to
-- POSTED rows only (a CANCELLED invoice frees its supplier_invoice_no for a corrected re-post) and
-- to non-null values (many GRNs predate this field, and NULL can't carry a duplicate-invoice
-- meaning). The service layer checks this proactively for a clear 409 message; this index is the
-- final race-condition safety net, same pattern as uq_purchase_invoices_org_invoice_no/
-- uq_purchase_invoices_grn.

CREATE UNIQUE INDEX uq_purchase_invoices_supplier_invoice_no
  ON purchase_invoices (organization_id, supplier_id, supplier_invoice_no)
  WHERE invoice_status = 'POSTED' AND supplier_invoice_no IS NOT NULL;
