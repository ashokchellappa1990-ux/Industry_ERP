// grns/grn_items/grn_audit_log belong to this module; gate_entries/first_weighments/
// second_weighments/vehicles/suppliers/transport_companies/warehouses/items/common_masters/
// tax_registrations/contacts/purchase_invoices are read-only cross-module joins here (AGENTS.md
// rule 5 permits cross-module reads via SQL inside a module's own query file - only cross-module
// writes are forbidden; this module never writes to purchase_invoices).

export const GrnQueries = {
  findAccessibleOrganizationForUser: `
    SELECT o.id, o.organization_code, o.organization_name, o.organization_status, o.tenant_id
    FROM organizations o
    JOIN user_organization_memberships uom ON uom.organization_id = o.id
    WHERE o.id = $1
      AND uom.user_id = $2
      AND uom.membership_status = 'active'
  `,

  findBranchScopeCheckById: `SELECT id, organization_id, branch_status AS status FROM branches WHERE id = $1`,
  findSupplierScopeCheckById: `SELECT id, organization_id, supplier_status AS status FROM suppliers WHERE id = $1`,
  findWarehouseScopeCheckById: `SELECT id, organization_id, warehouse_status AS status FROM warehouses WHERE id = $1`,
  findVehicleDetailForGrn: `SELECT id, organization_id, vehicle_status AS status, owner_type, transport_company_id FROM vehicles WHERE id = $1`,
  findTransportCompanyScopeCheckById: `SELECT id, organization_id, transport_company_status AS status FROM transport_companies WHERE id = $1`,

  findItemDetailForGrn: `
    SELECT id, organization_id, item_status, gst_rate_percent, base_uom_id
    FROM items
    WHERE id = $1
  `,

  findStatusCheckById: `SELECT id, organization_id, grn_status FROM grns WHERE id = $1`,

  // $1 gate entry id, $2 userId - the single gate entry's weighment-derived figures, re-fetched at
  // create time so the server (not the client) is the source of truth for what gets copied in.
  findEligibleGateEntryById: `
    SELECT ge.id, ge.gate_entry_no, ge.entry_date_time, ge.vehicle_id, v.vehicle_no,
           ge.supplier_id, s.supplier_name, ge.transport_company_id, tc.transport_company_name,
           fw.weight_slip_ref_number, fw.supplier_slip_net_weight AS net_weight_as_per_bill,
           fw.item_id, i.item_name, i.gst_rate_percent AS item_gst_rate_percent, fw.inventory_movement_storage_location_id,
           sl.storage_location_name, sl.warehouse_id AS item_warehouse_id, w.warehouse_name AS item_warehouse_name,
           sw.tare_weight, fw.gross_weight, sw.net_weight
    FROM gate_entries ge
    JOIN user_organization_memberships uom ON uom.organization_id = ge.organization_id
    JOIN vehicles v ON v.id = ge.vehicle_id
    LEFT JOIN suppliers s ON s.id = ge.supplier_id
    LEFT JOIN transport_companies tc ON tc.id = ge.transport_company_id
    JOIN first_weighments fw ON fw.gate_entry_id = ge.id
    JOIN second_weighments sw ON sw.gate_entry_id = ge.id
    LEFT JOIN items i ON i.id = fw.item_id
    LEFT JOIN storage_locations sl ON sl.id = fw.inventory_movement_storage_location_id
    LEFT JOIN warehouses w ON w.id = sl.warehouse_id
    LEFT JOIN grns g ON g.gate_entry_id = ge.id
    WHERE ge.id = $1
      AND uom.user_id = $2
      AND uom.membership_status = 'active'
      AND ge.entry_type = 'RAW_MATERIAL'
      AND g.id IS NULL
  `,

  // $1 userId, $2 search ('%term%' or null), $3 supplierName ('%term%' or null), $4 pageSize,
  // $5 offset. orderByColumn comes from the GRN_ELIGIBLE_GATE_ENTRY_SORTABLE_COLUMNS allowlist,
  // never from client input directly.
  listEligibleGateEntries: (orderByColumn: string, direction: 'ASC' | 'DESC') => `
    SELECT ge.id, ge.gate_entry_no, ge.entry_date_time, ge.vehicle_id, v.vehicle_no,
           ge.supplier_id, s.supplier_name, ge.transport_company_id, tc.transport_company_name,
           fw.weight_slip_ref_number, fw.supplier_slip_net_weight AS net_weight_as_per_bill,
           fw.item_id, i.item_name, i.gst_rate_percent AS item_gst_rate_percent, fw.inventory_movement_storage_location_id,
           sl.storage_location_name, sl.warehouse_id AS item_warehouse_id, w.warehouse_name AS item_warehouse_name,
           sw.tare_weight, fw.gross_weight, sw.net_weight
    FROM gate_entries ge
    JOIN user_organization_memberships uom ON uom.organization_id = ge.organization_id
    JOIN vehicles v ON v.id = ge.vehicle_id
    LEFT JOIN suppliers s ON s.id = ge.supplier_id
    LEFT JOIN transport_companies tc ON tc.id = ge.transport_company_id
    JOIN first_weighments fw ON fw.gate_entry_id = ge.id
    JOIN second_weighments sw ON sw.gate_entry_id = ge.id
    LEFT JOIN items i ON i.id = fw.item_id
    LEFT JOIN storage_locations sl ON sl.id = fw.inventory_movement_storage_location_id
    LEFT JOIN warehouses w ON w.id = sl.warehouse_id
    LEFT JOIN grns g ON g.gate_entry_id = ge.id
    WHERE uom.user_id = $1
      AND uom.membership_status = 'active'
      AND ge.entry_type = 'RAW_MATERIAL'
      AND g.id IS NULL
      AND ($2::text IS NULL OR ge.gate_entry_no ILIKE $2 OR v.vehicle_no ILIKE $2 OR s.supplier_name ILIKE $2)
      AND ($3::text IS NULL OR s.supplier_name ILIKE $3)
    ORDER BY ${orderByColumn} ${direction}
    LIMIT $4 OFFSET $5
  `,

  countEligibleGateEntries: `
    SELECT COUNT(*)::int AS total
    FROM gate_entries ge
    JOIN user_organization_memberships uom ON uom.organization_id = ge.organization_id
    JOIN vehicles v ON v.id = ge.vehicle_id
    LEFT JOIN suppliers s ON s.id = ge.supplier_id
    JOIN first_weighments fw ON fw.gate_entry_id = ge.id
    JOIN second_weighments sw ON sw.gate_entry_id = ge.id
    LEFT JOIN grns g ON g.gate_entry_id = ge.id
    WHERE uom.user_id = $1
      AND uom.membership_status = 'active'
      AND ge.entry_type = 'RAW_MATERIAL'
      AND g.id IS NULL
      AND ($2::text IS NULL OR ge.gate_entry_no ILIKE $2 OR v.vehicle_no ILIKE $2 OR s.supplier_name ILIKE $2)
      AND ($3::text IS NULL OR s.supplier_name ILIKE $3)
  `,

  // $1 userId, $2 organizationId, $3 branchId, $4 supplierId, $5 sourceType, $6 grnStatus,
  // $7 paymentStatus, $8 search, $9 grnDateFrom, $10 grnDateTo, $11 supplierName,
  // $12 purchaseInvoiceStatus, then (list only) $13 pageSize, $14 offset.
  list: (orderByColumn: string, direction: 'ASC' | 'DESC') => `
    SELECT g.id, g.organization_id, o.organization_name, o.organization_code, g.branch_id, b.branch_name,
           g.source_type, g.gate_entry_id, ge.gate_entry_no, g.grn_no, g.grn_date,
           g.supplier_id, s.supplier_name, g.warehouse_id, w.warehouse_name,
           g.grn_status, g.payment_status, COALESCE(pi.invoice_status, 'NOT_POSTED') AS purchase_invoice_status,
           g.supplier_invoice_no, pi.purchase_invoice_no,
           (SELECT COALESCE(SUM(gi.quantity), 0) FROM grn_items gi WHERE gi.grn_id = g.id) AS total_quantity,
           g.grand_total, g.created_at
    FROM grns g
    JOIN organizations o ON o.id = g.organization_id
    JOIN branches b ON b.id = g.branch_id
    JOIN suppliers s ON s.id = g.supplier_id
    LEFT JOIN warehouses w ON w.id = g.warehouse_id
    LEFT JOIN gate_entries ge ON ge.id = g.gate_entry_id
    LEFT JOIN purchase_invoices pi ON pi.grn_id = g.id
    JOIN user_organization_memberships uom ON uom.organization_id = g.organization_id
    WHERE uom.user_id = $1
      AND uom.membership_status = 'active'
      AND ($2::bigint IS NULL OR g.organization_id = $2::bigint)
      AND ($3::bigint IS NULL OR g.branch_id = $3::bigint)
      AND ($4::bigint IS NULL OR g.supplier_id = $4::bigint)
      AND ($5::varchar IS NULL OR g.source_type = $5::varchar)
      AND ($6::varchar IS NULL OR g.grn_status = $6::varchar)
      AND ($7::varchar IS NULL OR g.payment_status = $7::varchar)
      AND ($8::text IS NULL OR g.grn_no ILIKE $8 OR s.supplier_name ILIKE $8 OR ge.gate_entry_no ILIKE $8)
      AND ($9::date IS NULL OR g.grn_date::date >= $9::date)
      AND ($10::date IS NULL OR g.grn_date::date <= $10::date)
      AND ($11::text IS NULL OR s.supplier_name ILIKE $11)
      AND ($12::varchar IS NULL OR COALESCE(pi.invoice_status, 'NOT_POSTED') = $12::varchar)
    ORDER BY ${orderByColumn} ${direction}
    LIMIT $13 OFFSET $14
  `,

  count: `
    SELECT COUNT(*)::int AS total
    FROM grns g
    JOIN suppliers s ON s.id = g.supplier_id
    LEFT JOIN gate_entries ge ON ge.id = g.gate_entry_id
    LEFT JOIN purchase_invoices pi ON pi.grn_id = g.id
    JOIN user_organization_memberships uom ON uom.organization_id = g.organization_id
    WHERE uom.user_id = $1
      AND uom.membership_status = 'active'
      AND ($2::bigint IS NULL OR g.organization_id = $2::bigint)
      AND ($3::bigint IS NULL OR g.branch_id = $3::bigint)
      AND ($4::bigint IS NULL OR g.supplier_id = $4::bigint)
      AND ($5::varchar IS NULL OR g.source_type = $5::varchar)
      AND ($6::varchar IS NULL OR g.grn_status = $6::varchar)
      AND ($7::varchar IS NULL OR g.payment_status = $7::varchar)
      AND ($8::text IS NULL OR g.grn_no ILIKE $8 OR s.supplier_name ILIKE $8 OR ge.gate_entry_no ILIKE $8)
      AND ($9::date IS NULL OR g.grn_date::date >= $9::date)
      AND ($10::date IS NULL OR g.grn_date::date <= $10::date)
      AND ($11::text IS NULL OR s.supplier_name ILIKE $11)
      AND ($12::varchar IS NULL OR COALESCE(pi.invoice_status, 'NOT_POSTED') = $12::varchar)
  `,

  summaryCounts: `
    SELECT
      COUNT(*)::int AS total,
      COUNT(*) FILTER (WHERE g.grn_status = 'DRAFT')::int AS draft,
      COUNT(*) FILTER (WHERE g.grn_status = 'POSTED')::int AS posted,
      COUNT(*) FILTER (WHERE g.grn_status = 'CANCELLED')::int AS cancelled,
      COUNT(*) FILTER (WHERE g.payment_status != 'PAID' AND g.grn_status != 'CANCELLED')::int AS unpaid
    FROM grns g
    JOIN user_organization_memberships uom ON uom.organization_id = g.organization_id
    WHERE uom.user_id = $1
      AND uom.membership_status = 'active'
  `,

  findListItemById: `
    SELECT g.id, g.organization_id, o.organization_name, o.organization_code, g.branch_id, b.branch_name,
           g.source_type, g.gate_entry_id, ge.gate_entry_no, g.grn_no, g.grn_date,
           g.supplier_id, s.supplier_name, g.warehouse_id, w.warehouse_name,
           g.grn_status, g.payment_status, COALESCE(pi.invoice_status, 'NOT_POSTED') AS purchase_invoice_status,
           g.supplier_invoice_no, pi.purchase_invoice_no,
           (SELECT COALESCE(SUM(gi.quantity), 0) FROM grn_items gi WHERE gi.grn_id = g.id) AS total_quantity,
           g.grand_total, g.created_at
    FROM grns g
    JOIN organizations o ON o.id = g.organization_id
    JOIN branches b ON b.id = g.branch_id
    JOIN suppliers s ON s.id = g.supplier_id
    LEFT JOIN warehouses w ON w.id = g.warehouse_id
    LEFT JOIN gate_entries ge ON ge.id = g.gate_entry_id
    LEFT JOIN purchase_invoices pi ON pi.grn_id = g.id
    WHERE g.id = $1
      AND g.organization_id = $2
  `,

  findEditDetailByIdForUser: `
    SELECT g.id, g.organization_id, g.branch_id, g.source_type, g.gate_entry_id, g.grn_no, g.grn_date,
           g.supplier_id, g.warehouse_id, g.supplier_invoice_no, g.supplier_invoice_date, g.supplier_po_no,
           g.supplier_invoice_value, g.weight_slip_ref_number, g.tare_weight, g.gross_weight, g.net_weight,
           g.net_weight_as_per_bill, g.vehicle_id, g.transport_company_id, g.lr_docket_no, g.eway_bill_no,
           g.freight_amount, g.freight_paid_by, g.transit_pass_ref_no, g.transit_pass_qty, g.transit_pass_value,
           g.payment_status, g.amount_paid, g.payment_mode,
           g.payment_reference, g.payment_date, g.payment_terms, g.credit_days, g.payment_due_date,
           g.subtotal_amount, g.tax_amount, g.other_charges, g.round_off, g.grand_total, g.notes, g.grn_status
    FROM grns g
    JOIN user_organization_memberships uom ON uom.organization_id = g.organization_id
    WHERE g.id = $1
      AND uom.user_id = $2
      AND uom.membership_status = 'active'
  `,

  findItemsByGrnId: `
    SELECT gi.item_id, i.item_code, i.item_name, gi.quantity, gi.uom_id, uom.master_code AS uom_code,
           gi.purchase_rate, gi.tax_percent, gi.line_amount, gi.line_tax_amount, gi.line_total
    FROM grn_items gi
    JOIN items i ON i.id = gi.item_id
    LEFT JOIN common_masters uom ON uom.id = gi.uom_id
    WHERE gi.grn_id = $1
    ORDER BY gi.line_order ASC
  `,

  findViewDetailByIdForUser: `
    SELECT g.id, g.organization_id, o.organization_name, o.organization_code, g.branch_id, b.branch_name,
           g.source_type, g.gate_entry_id, ge.gate_entry_no, g.grn_no, g.grn_date,
           g.supplier_id, s.supplier_name, g.warehouse_id, w.warehouse_name,
           g.supplier_invoice_no, g.supplier_invoice_date, g.supplier_po_no, g.supplier_invoice_value,
           g.weight_slip_ref_number, g.tare_weight, g.gross_weight, g.net_weight, g.net_weight_as_per_bill,
           g.vehicle_id, v.vehicle_no, g.transport_company_id, tc.transport_company_name,
           g.lr_docket_no, g.eway_bill_no, g.freight_amount, g.freight_paid_by,
           g.transit_pass_ref_no, g.transit_pass_qty, g.transit_pass_value,
           g.payment_status, g.amount_paid, g.payment_mode, g.payment_reference, g.payment_date,
           g.payment_terms, g.credit_days, g.payment_due_date,
           g.subtotal_amount, g.tax_amount, g.other_charges, g.round_off, g.grand_total, g.notes, g.grn_status,
           g.created_at, g.updated_at,
           gstin.registration_number AS supplier_gstin, sc.contact_person AS supplier_contact_person,
           sc.mobile_number AS supplier_contact_mobile
    FROM grns g
    JOIN organizations o ON o.id = g.organization_id
    JOIN branches b ON b.id = g.branch_id
    JOIN suppliers s ON s.id = g.supplier_id
    LEFT JOIN warehouses w ON w.id = g.warehouse_id
    LEFT JOIN gate_entries ge ON ge.id = g.gate_entry_id
    LEFT JOIN vehicles v ON v.id = g.vehicle_id
    LEFT JOIN transport_companies tc ON tc.id = g.transport_company_id
    LEFT JOIN contacts sc ON sc.supplier_id = s.id AND sc.is_primary = true
    LEFT JOIN LATERAL (
      SELECT tr.registration_number
      FROM tax_registrations tr
      JOIN common_masters ct ON ct.id = tr.tax_type_id AND ct.master_code = 'IN-GST'
      WHERE tr.supplier_id = s.id
      ORDER BY tr.created_at ASC
      LIMIT 1
    ) gstin ON true
    JOIN user_organization_memberships uom ON uom.organization_id = g.organization_id
    WHERE g.id = $1
      AND uom.user_id = $2
      AND uom.membership_status = 'active'
  `,

  findAuditHistory: `
    SELECT gal.id, gal.action, gal.previous_status, gal.new_status, gal.performed_at, gal.remarks,
           u.full_name AS performed_by_name
    FROM grn_audit_log gal
    LEFT JOIN users u ON u.id = gal.performed_by
    WHERE gal.grn_id = $1
    ORDER BY gal.performed_at ASC, gal.id ASC
  `,

  insert: `
    INSERT INTO grns (
      organization_id, branch_id, source_type, gate_entry_id, grn_no, grn_date, supplier_id, warehouse_id,
      supplier_invoice_no, supplier_invoice_date, supplier_po_no, supplier_invoice_value,
      weight_slip_ref_number, tare_weight, gross_weight, net_weight, net_weight_as_per_bill,
      vehicle_id, transport_company_id, lr_docket_no, eway_bill_no, freight_amount, freight_paid_by,
      transit_pass_ref_no, transit_pass_qty, transit_pass_value,
      payment_status, amount_paid, payment_mode, payment_reference, payment_date, payment_terms,
      credit_days, payment_due_date, subtotal_amount, tax_amount, other_charges, round_off, grand_total,
      notes, grn_status, application_type, created_by, updated_by
    ) VALUES (
      $1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19, $20, $21, $22,
      $23, $24, $25, $26, $27, $28, $29, $30, $31, $32, $33, $34, $35, $36, $37, $38, $39, $40, $41, 'WEB', $42, $42
    )
    RETURNING id
  `,

  insertItem: `
    INSERT INTO grn_items (grn_id, item_id, quantity, uom_id, purchase_rate, tax_percent, line_amount, line_tax_amount, line_total, line_order)
    VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
  `,

  deleteItems: `DELETE FROM grn_items WHERE grn_id = $1`,

  update: `
    UPDATE grns
    SET branch_id = $3, supplier_id = $4, warehouse_id = $5, supplier_invoice_no = $6, supplier_invoice_date = $7,
        supplier_po_no = $8, supplier_invoice_value = $9, vehicle_id = $10, transport_company_id = $11,
        lr_docket_no = $12, eway_bill_no = $13, freight_amount = $14, freight_paid_by = $15,
        transit_pass_ref_no = $16, transit_pass_qty = $17, transit_pass_value = $18,
        payment_status = $19, amount_paid = $20, payment_mode = $21, payment_reference = $22, payment_date = $23,
        payment_terms = $24, credit_days = $25, payment_due_date = $26, subtotal_amount = $27, tax_amount = $28,
        other_charges = $29, round_off = $30, grand_total = $31, notes = $32, updated_by = $33, updated_at = now()
    WHERE id = $1 AND organization_id = $2
  `,

  updateStatus: `
    UPDATE grns SET grn_status = $3, updated_by = $4, updated_at = now() WHERE id = $1 AND organization_id = $2
  `,

  insertAuditLog: `
    INSERT INTO grn_audit_log (grn_id, action, previous_status, new_status, performed_by, remarks, application_type)
    VALUES ($1, $2, $3, $4, $5, $6, 'WEB')
  `,
};
