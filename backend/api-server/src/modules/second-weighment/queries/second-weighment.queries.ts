// second_weighments belongs to this module; gate_entries/vehicles/customers/suppliers/first_weighments
// are read-only cross-module joins here (AGENTS.md rule 5 permits cross-module reads via SQL inside a
// module's own query file - only cross-module writes are forbidden).

export const SecondWeighmentQueries = {
  findAccessibleGateEntryForUser: `
    SELECT ge.id, ge.organization_id, ge.branch_id, ge.entry_type, ge.gate_entry_status
    FROM gate_entries ge
    JOIN user_organization_memberships uom ON uom.organization_id = ge.organization_id
    WHERE ge.id = $1
      AND uom.user_id = $2
      AND uom.membership_status = 'active'
  `,

  findFirstWeighmentByGateEntryId: `
    SELECT tare_weight, gross_weight
    FROM first_weighments
    WHERE gate_entry_id = $1
  `,

  findExistingByGateEntryId: `
    SELECT id, gate_entry_id, weighment_no, weighbridge_id, tare_weight, gross_weight, net_weight, operator,
           tolerance_exceeded, approval_status, remarks, created_at
    FROM second_weighments
    WHERE gate_entry_id = $1
  `,

  // $1 second weighment id, $2 userId - scoped to the user's accessible organizations, same
  // pattern as every other query here, so a user from another tenant gets a 404 rather than a 403.
  findDetailByIdForUser: `
    SELECT sw.id, sw.gate_entry_id, ge.gate_entry_no, ge.entry_type, ge.entry_date_time, ge.organization_id, ge.branch_id,
           v.vehicle_no, c.customer_name, s.supplier_name, tc.transport_company_name, ge.gate_entry_status,
           o.organization_name, sw.weighment_no, sw.weighbridge_id, wb.master_name AS weighbridge_name,
           sw.tare_weight, sw.gross_weight, sw.net_weight, sw.operator, sw.tolerance_exceeded, sw.approval_status,
           sw.remarks, sw.created_at
    FROM second_weighments sw
    JOIN gate_entries ge ON ge.id = sw.gate_entry_id
    JOIN organizations o ON o.id = ge.organization_id
    JOIN vehicles v ON v.id = ge.vehicle_id
    LEFT JOIN customers c ON c.id = ge.customer_id
    LEFT JOIN suppliers s ON s.id = ge.supplier_id
    LEFT JOIN transport_companies tc ON tc.id = ge.transport_company_id
    LEFT JOIN common_masters wb ON wb.id = sw.weighbridge_id
    JOIN user_organization_memberships uom ON uom.organization_id = ge.organization_id
    WHERE sw.id = $1
      AND uom.user_id = $2
      AND uom.membership_status = 'active'
  `,

  // $1 userId, $2 entryType, $3 search ('%term%' or null), $4 arrivalFrom, $5 arrivalTo, then
  // (list only) $6 pageSize, $7 offset.
  listEligible: `
    SELECT ge.id, ge.gate_entry_no, ge.entry_type, ge.entry_date_time, v.vehicle_no,
           c.customer_name, s.supplier_name, tc.transport_company_name, ge.gate_entry_status
    FROM gate_entries ge
    JOIN vehicles v ON v.id = ge.vehicle_id
    LEFT JOIN customers c ON c.id = ge.customer_id
    LEFT JOIN suppliers s ON s.id = ge.supplier_id
    LEFT JOIN transport_companies tc ON tc.id = ge.transport_company_id
    JOIN user_organization_memberships uom ON uom.organization_id = ge.organization_id
    JOIN first_weighments fw ON fw.gate_entry_id = ge.id
    LEFT JOIN second_weighments sw ON sw.gate_entry_id = ge.id
    WHERE uom.user_id = $1
      AND uom.membership_status = 'active'
      AND ge.gate_entry_status <> 'EXITED'
      AND sw.id IS NULL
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
    JOIN first_weighments fw ON fw.gate_entry_id = ge.id
    LEFT JOIN second_weighments sw ON sw.gate_entry_id = ge.id
    WHERE uom.user_id = $1
      AND uom.membership_status = 'active'
      AND ge.gate_entry_status <> 'EXITED'
      AND sw.id IS NULL
      AND ($2::varchar IS NULL OR ge.entry_type = $2::varchar)
      AND ($3::text IS NULL OR ge.gate_entry_no ILIKE $3 OR v.vehicle_no ILIKE $3 OR c.customer_name ILIKE $3 OR s.supplier_name ILIKE $3)
      AND ($4::date IS NULL OR ge.entry_date_time::date >= $4::date)
      AND ($5::date IS NULL OR ge.entry_date_time::date <= $5::date)
  `,

  listCompleted: `
    SELECT sw.id, sw.gate_entry_id, ge.gate_entry_no, ge.entry_type, ge.entry_date_time, v.vehicle_no,
           c.customer_name, s.supplier_name, tc.transport_company_name, ge.gate_entry_status,
           sw.weighment_no, sw.tare_weight, sw.gross_weight, sw.net_weight, sw.operator, sw.created_at
    FROM second_weighments sw
    JOIN gate_entries ge ON ge.id = sw.gate_entry_id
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
    ORDER BY sw.created_at DESC
    LIMIT $6 OFFSET $7
  `,

  countCompleted: `
    SELECT COUNT(*)::int AS total
    FROM second_weighments sw
    JOIN gate_entries ge ON ge.id = sw.gate_entry_id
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
      COUNT(*) FILTER (WHERE sw.created_at::date = CURRENT_DATE)::int AS today_count,
      COALESCE(SUM(sw.net_weight) FILTER (WHERE sw.created_at::date = CURRENT_DATE), 0) AS today_net_weight_sum,
      COUNT(*)::int AS completed_count
    FROM second_weighments sw
    JOIN gate_entries ge ON ge.id = sw.gate_entry_id
    JOIN user_organization_memberships uom ON uom.organization_id = ge.organization_id
    WHERE uom.user_id = $1
      AND uom.membership_status = 'active'
      AND ($2::varchar IS NULL OR ge.entry_type = $2::varchar)
  `,

  summaryPending: `
    SELECT COUNT(*)::int AS total
    FROM gate_entries ge
    JOIN user_organization_memberships uom ON uom.organization_id = ge.organization_id
    JOIN first_weighments fw ON fw.gate_entry_id = ge.id
    LEFT JOIN second_weighments sw ON sw.gate_entry_id = ge.id
    WHERE uom.user_id = $1
      AND uom.membership_status = 'active'
      AND ge.gate_entry_status <> 'EXITED'
      AND sw.id IS NULL
      AND ($2::varchar IS NULL OR ge.entry_type = $2::varchar)
  `,

  insert: `
    INSERT INTO second_weighments (
      organization_id, branch_id, gate_entry_id, weighment_no, weighbridge_id, tare_weight, gross_weight, net_weight,
      operator, tolerance_exceeded, approval_status, remarks, created_by, updated_by
    ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $13)
    RETURNING id
  `,

  // Full replace (PUT semantics, not a partial PATCH) - the edit form always resubmits every
  // editable field, same as the create form does. net_weight is always recomputed server-side
  // (service layer), never trusted from the client.
  update: `
    UPDATE second_weighments
    SET weighbridge_id = $2, tare_weight = $3, gross_weight = $4, net_weight = $5, operator = $6, remarks = $7,
        updated_by = $8, updated_at = now()
    WHERE id = $1
  `,

  insertAuditLog: `
    INSERT INTO second_weighment_audit_log (second_weighment_id, action, performed_by, remarks, application_type)
    VALUES ($1, $2, $3, $4, 'WEB')
  `,

  findAuditHistory: `
    SELECT sal.id, sal.action, sal.performed_at, sal.remarks, u.full_name AS performed_by_name
    FROM second_weighment_audit_log sal
    LEFT JOIN users u ON u.id = sal.performed_by
    WHERE sal.second_weighment_id = $1
    ORDER BY sal.performed_at ASC, sal.id ASC
  `,
};
