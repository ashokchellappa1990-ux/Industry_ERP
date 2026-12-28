// purchase_invoices/purchase_invoice_items/purchase_invoice_audit_log belong to this module;
// grns/grn_items/suppliers/users/tax_registrations are read-only cross-module joins here
// (AGENTS.md rule 5 permits cross-module reads via SQL inside a module's own query file - only
// cross-module writes are forbidden; this module never writes to grns/grn_items, and posts
// accounting entries only through accountingService, never accountingRepository directly).

export const PurchaseInvoiceQueries = {
  findAccessibleOrganizationForUser: `
    SELECT o.id, o.organization_code, o.organization_name, o.organization_status, o.tenant_id
    FROM organizations o
    JOIN user_organization_memberships uom ON uom.organization_id = o.id
    WHERE o.id = $1
      AND uom.user_id = $2
      AND uom.membership_status = 'active'
  `,

  // $1 grnId, $2 organizationId - re-fetched at post time so the server (not the client) is the
  // source of truth for what gets invoiced. A GRN is immutable once it leaves DRAFT, so these
  // totals are stable from here on. supplier_gstin/branch_gstin/organization_gstin each resolve
  // the first IN-GST tax registration on file for that owner (null if none) - used to decide
  // CGST+SGST vs IGST (place of supply: branch's GSTIN, falling back to the organization's).
  findGrnForPosting: `
    SELECT g.id, g.organization_id, g.branch_id, g.supplier_id, s.supplier_name, g.grn_status,
           g.supplier_invoice_no, g.supplier_invoice_date, g.payment_due_date,
           g.subtotal_amount, g.tax_amount, g.freight_amount, g.other_charges, g.round_off, g.grand_total,
           supplier_gstin.registration_number AS supplier_gstin,
           branch_gstin.registration_number AS branch_gstin,
           org_gstin.registration_number AS organization_gstin
    FROM grns g
    JOIN suppliers s ON s.id = g.supplier_id
    LEFT JOIN LATERAL (
      SELECT tr.registration_number
      FROM tax_registrations tr
      JOIN common_masters ct ON ct.id = tr.tax_type_id AND ct.master_code = 'IN-GST'
      WHERE tr.supplier_id = g.supplier_id
      ORDER BY tr.created_at ASC
      LIMIT 1
    ) supplier_gstin ON true
    LEFT JOIN LATERAL (
      SELECT tr.registration_number
      FROM tax_registrations tr
      JOIN common_masters ct ON ct.id = tr.tax_type_id AND ct.master_code = 'IN-GST'
      WHERE tr.branch_id = g.branch_id
      ORDER BY tr.created_at ASC
      LIMIT 1
    ) branch_gstin ON true
    LEFT JOIN LATERAL (
      SELECT tr.registration_number
      FROM tax_registrations tr
      JOIN common_masters ct ON ct.id = tr.tax_type_id AND ct.master_code = 'IN-GST'
      WHERE tr.organization_id = g.organization_id
      ORDER BY tr.created_at ASC
      LIMIT 1
    ) org_gstin ON true
    WHERE g.id = $1
      AND g.organization_id = $2
  `,

  findGrnItemsForPosting: `
    SELECT gi.id, gi.item_id, i.item_code, i.item_name, gi.quantity, gi.uom_id, uom.master_code AS uom_code,
           gi.purchase_rate, gi.tax_percent, gi.line_amount, gi.line_tax_amount, gi.line_total, gi.line_order
    FROM grn_items gi
    JOIN items i ON i.id = gi.item_id
    LEFT JOIN common_masters uom ON uom.id = gi.uom_id
    WHERE gi.grn_id = $1
    ORDER BY gi.line_order ASC
  `,

  findByGrnId: `
    SELECT pi.id, pi.organization_id, pi.branch_id, pi.grn_id, pi.supplier_id, s.supplier_name,
           pi.purchase_invoice_no, pi.invoice_date, pi.supplier_invoice_no, pi.supplier_invoice_date, pi.subtotal_amount, pi.tax_amount,
           pi.cgst_amount, pi.sgst_amount, pi.igst_amount, pi.supplier_gstin, pi.recipient_gstin, pi.is_intra_state,
           pi.other_charges, pi.round_off, pi.grand_total, pi.payment_due_date, pi.invoice_status,
           creator.full_name AS posted_by_name, pi.created_at,
           canceller.full_name AS cancelled_by_name, pi.cancelled_at, pi.cancellation_remarks,
           pi.journal_entry_id, pi.reversal_journal_entry_id
    FROM purchase_invoices pi
    JOIN suppliers s ON s.id = pi.supplier_id
    LEFT JOIN users creator ON creator.id = pi.created_by
    LEFT JOIN users canceller ON canceller.id = pi.cancelled_by
    WHERE pi.grn_id = $1
      AND pi.organization_id = $2
  `,

  findByIdForUser: `
    SELECT pi.id, pi.organization_id, pi.branch_id, pi.grn_id, pi.supplier_id, s.supplier_name,
           pi.purchase_invoice_no, pi.invoice_date, pi.supplier_invoice_no, pi.supplier_invoice_date, pi.subtotal_amount, pi.tax_amount,
           pi.cgst_amount, pi.sgst_amount, pi.igst_amount, pi.supplier_gstin, pi.recipient_gstin, pi.is_intra_state,
           pi.other_charges, pi.round_off, pi.grand_total, pi.payment_due_date, pi.invoice_status,
           creator.full_name AS posted_by_name, pi.created_at,
           canceller.full_name AS cancelled_by_name, pi.cancelled_at, pi.cancellation_remarks,
           pi.journal_entry_id, pi.reversal_journal_entry_id
    FROM purchase_invoices pi
    JOIN suppliers s ON s.id = pi.supplier_id
    JOIN user_organization_memberships uom ON uom.organization_id = pi.organization_id
    LEFT JOIN users creator ON creator.id = pi.created_by
    LEFT JOIN users canceller ON canceller.id = pi.cancelled_by
    WHERE pi.id = $1
      AND uom.user_id = $2
      AND uom.membership_status = 'active'
  `,

  findItemsByPurchaseInvoiceId: `
    SELECT pii.id, pii.item_id, i.item_code, i.item_name, pii.quantity, pii.uom_id, uom.master_code AS uom_code,
           pii.purchase_rate, pii.line_amount, pii.tax_percent,
           pii.cgst_percent, pii.cgst_amount, pii.sgst_percent, pii.sgst_amount, pii.igst_percent, pii.igst_amount,
           pii.line_tax_amount, pii.line_total
    FROM purchase_invoice_items pii
    JOIN items i ON i.id = pii.item_id
    LEFT JOIN common_masters uom ON uom.id = pii.uom_id
    WHERE pii.purchase_invoice_id = $1
    ORDER BY pii.line_order ASC
  `,

  // $1 organizationId, $2 supplierId, $3 supplierInvoiceNo - used to block re-posting the same
  // supplier's invoice twice (see uq_purchase_invoices_supplier_invoice_no for the DB-level
  // safety net). Only POSTED rows count; a cancelled invoice frees its number for re-posting.
  findActiveBySupplierInvoiceNo: `
    SELECT pi.id, pi.purchase_invoice_no
    FROM purchase_invoices pi
    WHERE pi.organization_id = $1
      AND pi.supplier_id = $2
      AND pi.supplier_invoice_no = $3
      AND pi.invoice_status = 'POSTED'
    LIMIT 1
  `,

  insert: `
    INSERT INTO purchase_invoices (
      organization_id, branch_id, grn_id, supplier_id, purchase_invoice_no, supplier_invoice_no,
      supplier_invoice_date, subtotal_amount, tax_amount, cgst_amount, sgst_amount, igst_amount,
      supplier_gstin, recipient_gstin, is_intra_state, other_charges, round_off, grand_total,
      payment_due_date, invoice_status, created_by, updated_by
    ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19, 'POSTED', $20, $20)
    RETURNING id
  `,

  insertItem: `
    INSERT INTO purchase_invoice_items (
      purchase_invoice_id, grn_item_id, item_id, quantity, uom_id, purchase_rate, line_amount,
      tax_percent, cgst_percent, cgst_amount, sgst_percent, sgst_amount, igst_percent, igst_amount,
      line_tax_amount, line_total, line_order
    ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17)
  `,

  setJournalEntryId: `
    UPDATE purchase_invoices SET journal_entry_id = $2, updated_by = $3, updated_at = now() WHERE id = $1
  `,

  updateStatusCancelled: `
    UPDATE purchase_invoices
    SET invoice_status = 'CANCELLED', reversal_journal_entry_id = $2, cancelled_by = $3, cancelled_at = now(),
        cancellation_remarks = $4, updated_by = $3, updated_at = now()
    WHERE id = $1
  `,

  insertAuditLog: `
    INSERT INTO purchase_invoice_audit_log (purchase_invoice_id, action, performed_by, remarks, application_type)
    VALUES ($1, $2, $3, $4, 'WEB')
  `,
};
