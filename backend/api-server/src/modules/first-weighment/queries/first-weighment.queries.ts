// first_weighments belongs to this module; gate_entries/vehicles/customers/suppliers/items are
// read-only cross-module joins here (AGENTS.md rule 5 permits cross-module reads via SQL inside a
// module's own query file - only cross-module writes are forbidden).

export const FirstWeighmentQueries = {
  findAccessibleGateEntryForUser: `
    SELECT ge.id, ge.organization_id, ge.branch_id, ge.entry_type, ge.gate_entry_status
    FROM gate_entries ge
    JOIN user_organization_memberships uom ON uom.organization_id = ge.organization_id
    WHERE ge.id = $1
      AND uom.user_id = $2
      AND uom.membership_status = 'active'
  `,

  findItemScopeCheckById: `SELECT id, organization_id, item_status FROM items WHERE id = $1`,

  findStorageLocationScopeCheckById: `SELECT id, branch_id, storage_location_status FROM storage_locations WHERE id = $1`,

  findExistingByGateEntryId: `
    SELECT id, gate_entry_id, weighment_no, weighbridge_id, tare_weight, gross_weight, operator,
           supplier_slip_net_weight, weight_slip_ref_number, inventory_movement_storage_location_id, item_id, remarks, created_at
    FROM first_weighments
    WHERE gate_entry_id = $1
  `,

  // $1 first weighment id, $2 userId - scoped to the user's accessible organizations, same pattern
  // as every other query here, so a user from another tenant gets a 404 rather than a 403.
  findDetailByIdForUser: `
    SELECT fw.id, fw.gate_entry_id, ge.gate_entry_no, ge.entry_type, ge.entry_date_time, ge.organization_id, ge.branch_id,
           v.vehicle_no, c.customer_name, s.supplier_name, tc.transport_company_name, ge.gate_entry_status,
           o.organization_name, fw.weighment_no, fw.weighbridge_id, wb.master_name AS weighbridge_name,
           fw.tare_weight, fw.gross_weight, fw.operator, fw.supplier_slip_net_weight, fw.weight_slip_ref_number,
           fw.inventory_movement_storage_location_id, sl.storage_location_name, fw.item_id, i.item_name,
           fw.remarks, fw.created_at
    FROM first_weighments fw
    JOIN gate_entries ge ON ge.id = fw.gate_entry_id
    JOIN organizations o ON o.id = ge.organization_id
    JOIN vehicles v ON v.id = ge.vehicle_id
    LEFT JOIN customers c ON c.id = ge.customer_id
    LEFT JOIN suppliers s ON s.id = ge.supplier_id
    LEFT JOIN transport_companies tc ON tc.id = ge.transport_company_id
    LEFT JOIN common_masters wb ON wb.id = fw.weighbridge_id
    LEFT JOIN storage_locations sl ON sl.id = fw.inventory_movement_storage_location_id
    LEFT JOIN items i ON i.id = fw.item_id
    JOIN user_organization_memberships uom ON uom.organization_id = ge.organization_id
    WHERE fw.id = $1
      AND uom.user_id = $2
      AND uom.membership_status = 'active'
  `,

  // $1 userId, $2 entryType, $3 search ('%term%' or null), $4 arrivalFrom, $5 arrivalTo, then
  // (list only) $6 pageSize, $7 offset.
  listEligible: `
    SELECT ge.id, ge.gate_entry_no, ge.entry_type, ge.entry_date_time, v.vehicle_no, ge.branch_id,
           c.customer_name, s.supplier_name, tc.transport_company_name, ge.gate_entry_status
    FROM gate_entries ge
    JOIN vehicles v ON v.id = ge.vehicle_id
    LEFT JOIN customers c ON c.id = ge.customer_id
    LEFT JOIN suppliers s ON s.id = ge.supplier_id
    LEFT JOIN transport_companies tc ON tc.id = ge.transport_company_id
    JOIN user_organization_memberships uom ON uom.organization_id = ge.organization_id
    LEFT JOIN first_weighments fw ON fw.gate_entry_id = ge.id
    WHERE uom.user_id = $1
      AND uom.membership_status = 'active'
      AND ge.gate_entry_status <> 'EXITED'
      AND fw.id IS NULL
      AND ($2::varchar IS NULL OR ge.entry_type = $2::varchar)
      AND ($3::text IS NULL OR ge.gate_entry_no ILIKE $3 OR v.vehicle_no ILIKE $3 OR c.customer_name ILIKE $3 OR s.supplier_name ILIKE $3)
      AND ($4::date IS NULL OR ge.entry_date_time::date >= $4::date)
      AND ($5::date IS NULL OR ge.entry_date_time::date <= $5::date)
    ORDER BY ge.entry_date_time ASC
    LIMIT $6 OFFSET $7
  `,

  countEligible: `
    SELECT COUNT(*)::int AS total
    FROM gate_entries ge
    JOIN vehicles v ON v.id = ge.vehicle_id
    LEFT JOIN customers c ON c.id = ge.customer_id
    LEFT JOIN suppliers s ON s.id = ge.supplier_id
    JOIN user_organization_memberships uom ON uom.organization_id = ge.organization_id
    LEFT JOIN first_weighments fw ON fw.gate_entry_id = ge.id
    WHERE uom.user_id = $1
      AND uom.membership_status = 'active'
      AND ge.gate_entry_status <> 'EXITED'
      AND fw.id IS NULL
      AND ($2::varchar IS NULL OR ge.entry_type = $2::varchar)
      AND ($3::text IS NULL OR ge.gate_entry_no ILIKE $3 OR v.vehicle_no ILIKE $3 OR c.customer_name ILIKE $3 OR s.supplier_name ILIKE $3)
      AND ($4::date IS NULL OR ge.entry_date_time::date >= $4::date)
      AND ($5::date IS NULL OR ge.entry_date_time::date <= $5::date)
  `,

  listCompleted: `
    SELECT fw.id, fw.gate_entry_id, ge.gate_entry_no, ge.entry_type, ge.entry_date_time, v.vehicle_no,
           c.customer_name, s.supplier_name, tc.transport_company_name, ge.gate_entry_status,
           fw.weighment_no, fw.tare_weight, fw.gross_weight, fw.operator, fw.created_at
    FROM first_weighments fw
    JOIN gate_entries ge ON ge.id = fw.gate_entry_id
    JOIN vehicles v ON v.id = ge.vehicle_id
    LEFT JOIN customers c ON c.id = ge.customer_id
    LEFT JOIN suppliers s ON s.id = ge.supplier_id
    LEFT JOIN transport_companies tc ON tc.id = ge.transport_company_id
    JOIN user_organization_memberships uom ON uom.organization_id = ge.organization_id
    WHERE uom.user_id = $1
      AND uom.membership_status = 'active'
      AND ($2::varchar IS NULL OR ge.entry_type = $2::varchar)
      AND ($3::text IS NULL OR ge.gate_entry_no ILIKE $3 OR v.vehicle_no ILIKE $3 OR c.customer_name ILIKE $3 OR s.supplier_name ILIKE $3)
      AND ($4::date IS NULL OR ge.entry_date_time::date >= $4::date)
      AND ($5::date IS NULL OR ge.entry_date_time::date <= $5::date)
    ORDER BY fw.created_at DESC
    LIMIT $6 OFFSET $7
  `,

  countCompleted: `
    SELECT COUNT(*)::int AS total
    FROM first_weighments fw
    JOIN gate_entries ge ON ge.id = fw.gate_entry_id
    JOIN vehicles v ON v.id = ge.vehicle_id
    LEFT JOIN customers c ON c.id = ge.customer_id
    LEFT JOIN suppliers s ON s.id = ge.supplier_id
    JOIN user_organization_memberships uom ON uom.organization_id = ge.organization_id
    WHERE uom.user_id = $1
      AND uom.membership_status = 'active'
      AND ($2::varchar IS NULL OR ge.entry_type = $2::varchar)
      AND ($3::text IS NULL OR ge.gate_entry_no ILIKE $3 OR v.vehicle_no ILIKE $3 OR c.customer_name ILIKE $3 OR s.supplier_name ILIKE $3)
      AND ($4::date IS NULL OR ge.entry_date_time::date >= $4::date)
      AND ($5::date IS NULL OR ge.entry_date_time::date <= $5::date)
  `,

  // Summary (stat cards) - entryType-scoped only, not affected by the search/date filters above.
  summaryToday: `
    SELECT
      COUNT(*) FILTER (WHERE fw.created_at::date = CURRENT_DATE)::int AS today_count,
      COALESCE(SUM(CASE WHEN ge.entry_type = 'DISPATCH' THEN fw.tare_weight ELSE fw.gross_weight END)
        FILTER (WHERE fw.created_at::date = CURRENT_DATE), 0) AS today_weight_sum,
      COUNT(*)::int AS completed_count
    FROM first_weighments fw
    JOIN gate_entries ge ON ge.id = fw.gate_entry_id
    JOIN user_organization_memberships uom ON uom.organization_id = ge.organization_id
    WHERE uom.user_id = $1
      AND uom.membership_status = 'active'
      AND ($2::varchar IS NULL OR ge.entry_type = $2::varchar)
  `,

  summaryPending: `
    SELECT COUNT(*)::int AS total
    FROM gate_entries ge
    JOIN user_organization_memberships uom ON uom.organization_id = ge.organization_id
    LEFT JOIN first_weighments fw ON fw.gate_entry_id = ge.id
    WHERE uom.user_id = $1
      AND uom.membership_status = 'active'
      AND ge.gate_entry_status <> 'EXITED'
      AND fw.id IS NULL
      AND ($2::varchar IS NULL OR ge.entry_type = $2::varchar)
  `,

  insert: `
    INSERT INTO first_weighments (
      organization_id, branch_id, gate_entry_id, weighment_no, weighbridge_id, tare_weight, gross_weight,
      operator, supplier_slip_net_weight, weight_slip_ref_number, inventory_movement_storage_location_id, item_id, remarks,
      created_by, updated_by
    ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $14)
    RETURNING id
  `,

  // Full replace (PUT semantics, not a partial PATCH) - the edit form always resubmits every
  // editable field, same as the create form does.
  update: `
    UPDATE first_weighments
    SET weighbridge_id = $2, tare_weight = $3, gross_weight = $4, operator = $5, supplier_slip_net_weight = $6,
        weight_slip_ref_number = $7, inventory_movement_storage_location_id = $8, item_id = $9, remarks = $10,
        updated_by = $11, updated_at = now()
    WHERE id = $1
  `,

  insertAuditLog: `
    INSERT INTO first_weighment_audit_log (first_weighment_id, action, performed_by, remarks, application_type)
    VALUES ($1, $2, $3, $4, 'WEB')
  `,

  findAuditHistory: `
    SELECT fal.id, fal.action, fal.performed_at, fal.remarks, u.full_name AS performed_by_name
    FROM first_weighment_audit_log fal
    LEFT JOIN users u ON u.id = fal.performed_by
    WHERE fal.first_weighment_id = $1
    ORDER BY fal.performed_at ASC, fal.id ASC
  `,
};
