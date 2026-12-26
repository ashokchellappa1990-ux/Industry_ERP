// Dynamic ORDER BY is built from GATE_ENTRY_LIST_SORTABLE_COLUMNS (a fixed, code-defined
// allowlist in gate-entry.model.ts) - never from raw user input - per AGENTS.md's SQL safety
// rule. Every filter value itself is still a bound parameter.

const GATE_ENTRY_LIST_SELECT = `
  SELECT
    ge.id, ge.organization_id, o.organization_name, o.organization_code,
    ge.branch_id, b.branch_name,
    ge.entry_type, ge.gate_entry_no, ge.entry_date_time,
    ge.vehicle_id, v.vehicle_no,
    ge.transport_company_id, tc.transport_company_name,
    ge.customer_id, c.customer_name,
    ge.supplier_id, s.supplier_name,
    ge.gate_entry_status, ge.created_at,
    EXISTS (SELECT 1 FROM first_weighments fw WHERE fw.gate_entry_id = ge.id) AS has_first_weighment,
    EXISTS (SELECT 1 FROM second_weighments sw WHERE sw.gate_entry_id = ge.id) AS has_second_weighment
  FROM gate_entries ge
  JOIN organizations o ON o.id = ge.organization_id
  JOIN branches b ON b.id = ge.branch_id
  JOIN vehicles v ON v.id = ge.vehicle_id
  LEFT JOIN transport_companies tc ON tc.id = ge.transport_company_id
  LEFT JOIN customers c ON c.id = ge.customer_id
  LEFT JOIN suppliers s ON s.id = ge.supplier_id
  JOIN user_organization_memberships uom_access ON uom_access.organization_id = ge.organization_id
  WHERE uom_access.user_id = $1
    AND uom_access.membership_status = 'active'
    AND ($2::text IS NULL OR ge.gate_entry_no ILIKE $2 OR v.vehicle_no ILIKE $2)
    AND ($3::bigint IS NULL OR ge.organization_id = $3::bigint)
    AND ($4::bigint IS NULL OR ge.branch_id = $4::bigint)
    AND ($5::varchar IS NULL OR ge.entry_type = $5::varchar)
    AND ($6::varchar IS NULL OR ge.gate_entry_status = $6::varchar)
    AND ($7::date IS NULL OR ge.entry_date_time::date >= $7::date)
    AND ($8::date IS NULL OR ge.entry_date_time::date <= $8::date)
`;

const GATE_ENTRY_LIST_COUNT = `
  SELECT COUNT(*)::int AS total
  FROM gate_entries ge
  JOIN vehicles v ON v.id = ge.vehicle_id
  JOIN user_organization_memberships uom_access ON uom_access.organization_id = ge.organization_id
  WHERE uom_access.user_id = $1
    AND uom_access.membership_status = 'active'
    AND ($2::text IS NULL OR ge.gate_entry_no ILIKE $2 OR v.vehicle_no ILIKE $2)
    AND ($3::bigint IS NULL OR ge.organization_id = $3::bigint)
    AND ($4::bigint IS NULL OR ge.branch_id = $4::bigint)
    AND ($5::varchar IS NULL OR ge.entry_type = $5::varchar)
    AND ($6::varchar IS NULL OR ge.gate_entry_status = $6::varchar)
    AND ($7::date IS NULL OR ge.entry_date_time::date >= $7::date)
    AND ($8::date IS NULL OR ge.entry_date_time::date <= $8::date)
`;

export const GateEntryQueries = {
  list: (orderByColumn: string, direction: 'ASC' | 'DESC') => `
    ${GATE_ENTRY_LIST_SELECT}
    ORDER BY ${orderByColumn} ${direction}, ge.id ASC
    LIMIT $9 OFFSET $10
  `,
  count: GATE_ENTRY_LIST_COUNT,
  summaryCounts: `
    SELECT
      COUNT(*)::int AS total,
      COUNT(*) FILTER (WHERE ge.gate_entry_status = 'WAITING')::int AS waiting,
      COUNT(*) FILTER (WHERE ge.gate_entry_status = 'INSIDE_FACTORY')::int AS inside_factory,
      COUNT(*) FILTER (WHERE ge.gate_entry_status = 'LOADING')::int AS loading,
      COUNT(*) FILTER (WHERE ge.gate_entry_status = 'COMPLETED')::int AS completed,
      COUNT(*) FILTER (WHERE ge.gate_entry_status = 'EXITED')::int AS exited
    FROM gate_entries ge
    JOIN user_organization_memberships uom_access
      ON uom_access.organization_id = ge.organization_id
      AND uom_access.user_id = $1
      AND uom_access.membership_status = 'active'
    WHERE ($2::varchar IS NULL OR ge.entry_type = $2::varchar)
  `,
  findListItemById: `
    SELECT
      ge.id, ge.organization_id, o.organization_name, o.organization_code,
      ge.branch_id, b.branch_name,
      ge.entry_type, ge.gate_entry_no, ge.entry_date_time,
      ge.vehicle_id, v.vehicle_no,
      ge.transport_company_id, tc.transport_company_name,
      ge.customer_id, c.customer_name,
      ge.supplier_id, s.supplier_name,
      ge.gate_entry_status, ge.created_at,
      EXISTS (SELECT 1 FROM first_weighments fw WHERE fw.gate_entry_id = ge.id) AS has_first_weighment,
      EXISTS (SELECT 1 FROM second_weighments sw WHERE sw.gate_entry_id = ge.id) AS has_second_weighment
    FROM gate_entries ge
    JOIN organizations o ON o.id = ge.organization_id
    JOIN branches b ON b.id = ge.branch_id
    JOIN vehicles v ON v.id = ge.vehicle_id
    LEFT JOIN transport_companies tc ON tc.id = ge.transport_company_id
    LEFT JOIN customers c ON c.id = ge.customer_id
    LEFT JOIN suppliers s ON s.id = ge.supplier_id
    WHERE ge.id = $1 AND ge.organization_id = $2
  `,

  // Authorization check used before any read/write: is this organization one the caller actually
  // has an active membership in, and what is its current status/tenant?
  findAccessibleOrganizationForUser: `
    SELECT o.id, o.organization_code, o.organization_name, o.organization_status, o.tenant_id
    FROM organizations o
    JOIN user_organization_memberships uom ON uom.organization_id = o.id
    WHERE o.id = $1
      AND uom.user_id = $2
      AND uom.membership_status = 'active'
  `,

  findBranchScopeCheckById: `SELECT id, organization_id, branch_status FROM branches WHERE id = $1`,
  findVehicleScopeCheckById: `SELECT id, organization_id, vehicle_status FROM vehicles WHERE id = $1`,
  findCustomerScopeCheckById: `SELECT id, organization_id, customer_status FROM customers WHERE id = $1`,
  findSupplierScopeCheckById: `SELECT id, organization_id, supplier_status FROM suppliers WHERE id = $1`,
  findTransportCompanyScopeCheckById: `SELECT id, organization_id, transport_company_status FROM transport_companies WHERE id = $1`,
  findItemScopeCheckById: `SELECT id, organization_id, item_status FROM items WHERE id = $1`,
  findItemCategoryScopeCheckById: `SELECT id, organization_id, is_active FROM item_categories WHERE id = $1`,

  findStatusCheckById: `SELECT id, organization_id, gate_entry_status FROM gate_entries WHERE id = $1`,

  // Authorization check used before any edit read: is the target gate entry in an organization
  // the caller has an active membership in? Raw columns only (no name resolution) - this backs
  // the Edit form, which re-looks-up option lists client-side.
  findEditDetailByIdForUser: `
    SELECT
      ge.id, ge.organization_id, ge.branch_id, ge.entry_type, ge.gate_entry_no, ge.entry_date_time, ge.security_officer,
      ge.vehicle_id, ge.vehicle_type_id, ge.transport_company_id, ge.transport_mode, ge.trailer_number, ge.container_number,
      ge.dispatch_type, ge.customer_id, ge.delivery_address, ge.supplier_id, ge.item_category_id,
      ge.driver_name, ge.driver_mobile, ge.driver_license_no, ge.helper_name, ge.helper_mobile,
      ge.vehicle_capacity, ge.expected_load_weight, ge.seal_number, ge.gps_available,
      ge.purpose, ge.expected_exit_time, ge.loading_bay, ge.remarks, ge.currency_master_id, ge.gate_entry_status
    FROM gate_entries ge
    JOIN user_organization_memberships uom_access ON uom_access.organization_id = ge.organization_id
    WHERE ge.id = $1
      AND uom_access.user_id = $2
      AND uom_access.membership_status = 'active'
  `,

  insert: `
    INSERT INTO gate_entries (
      organization_id, branch_id, entry_type, gate_entry_no, entry_date_time, security_officer,
      vehicle_id, vehicle_type_id, transport_company_id, transport_mode, trailer_number, container_number,
      dispatch_type, customer_id, delivery_address, supplier_id, item_category_id,
      driver_name, driver_mobile, driver_license_no, helper_name, helper_mobile,
      vehicle_capacity, expected_load_weight, seal_number, gps_available,
      purpose, expected_exit_time, loading_bay, remarks, currency_master_id, gate_entry_status,
      application_type, created_by, updated_by
    ) VALUES (
      $1, $2, $3, $4, COALESCE($5::timestamptz, CURRENT_TIMESTAMP), $6,
      $7, $8, $9, $10, $11, $12,
      $13, $14, $15, $16, $17,
      $18, $19, $20, $21, $22,
      $23, $24, $25, $26,
      $27, $28, $29, $30, $31, $32,
      $33, $34, $34
    )
    RETURNING id
  `,

  insertItem: `
    INSERT INTO gate_entry_items (gate_entry_id, item_id, quantity, uom_id, line_order)
    VALUES ($1, $2, $3, $4, $5)
  `,

  deleteItems: `DELETE FROM gate_entry_items WHERE gate_entry_id = $1`,

  insertAuditLog: `
    INSERT INTO gate_entry_audit_log (gate_entry_id, action, previous_status, new_status, performed_by, remarks, application_type)
    VALUES ($1, $2, $3, $4, $5, $6, $7)
  `,

  update: `
    UPDATE gate_entries SET
      branch_id = $3, security_officer = $4,
      vehicle_id = $5, vehicle_type_id = $6, transport_company_id = $7, transport_mode = $8, trailer_number = $9, container_number = $10,
      dispatch_type = $11, customer_id = $12, delivery_address = $13, supplier_id = $14, item_category_id = $15,
      driver_name = $16, driver_mobile = $17, driver_license_no = $18, helper_name = $19, helper_mobile = $20,
      vehicle_capacity = $21, expected_load_weight = $22, seal_number = $23, gps_available = $24,
      purpose = $25, expected_exit_time = $26, loading_bay = $27, remarks = $28, currency_master_id = $29,
      updated_by = $30, updated_at = CURRENT_TIMESTAMP
    WHERE id = $1 AND organization_id = $2
  `,

  updateStatus: `
    UPDATE gate_entries SET gate_entry_status = $3, updated_by = $4, updated_at = CURRENT_TIMESTAMP
    WHERE id = $1 AND organization_id = $2
  `,

  findItemsByGateEntryId: `
    SELECT item_id, quantity, uom_id
    FROM gate_entry_items
    WHERE gate_entry_id = $1
    ORDER BY line_order ASC
  `,

  findViewItemsByGateEntryId: `
    SELECT gei.item_id, i.item_code, i.item_name, gei.quantity, cm.master_code AS uom_code
    FROM gate_entry_items gei
    JOIN items i ON i.id = gei.item_id
    LEFT JOIN common_masters cm ON cm.id = gei.uom_id
    WHERE gei.gate_entry_id = $1
    ORDER BY gei.line_order ASC
  `,

  findViewDetailByIdForUser: `
    SELECT
      ge.id, ge.organization_id, o.organization_name, o.organization_code,
      ge.branch_id, b.branch_name,
      ge.entry_type, ge.gate_entry_no, ge.entry_date_time, ge.security_officer,
      ge.vehicle_id, v.vehicle_no, ge.vehicle_type_id, cm_vt.master_name AS vehicle_type_name,
      ge.transport_company_id, tc.transport_company_name,
      ge.transport_mode, ge.trailer_number, ge.container_number,
      ge.dispatch_type, ge.customer_id, c.customer_name, ge.delivery_address,
      ge.supplier_id, s.supplier_name, ge.item_category_id, ic.category_name AS item_category_name,
      ge.driver_name, ge.driver_mobile, ge.driver_license_no, ge.helper_name, ge.helper_mobile,
      ge.vehicle_capacity, ge.expected_load_weight, ge.seal_number, ge.gps_available,
      ge.purpose, ge.expected_exit_time, ge.loading_bay, ge.remarks,
      ge.currency_master_id, cm_cur.master_code AS currency_code, cm_cur.metadata AS currency_metadata,
      ge.gate_entry_status, ge.created_at, ge.updated_at
    FROM gate_entries ge
    JOIN organizations o ON o.id = ge.organization_id
    JOIN branches b ON b.id = ge.branch_id
    JOIN vehicles v ON v.id = ge.vehicle_id
    LEFT JOIN common_masters cm_vt ON cm_vt.id = ge.vehicle_type_id
    LEFT JOIN transport_companies tc ON tc.id = ge.transport_company_id
    LEFT JOIN customers c ON c.id = ge.customer_id
    LEFT JOIN suppliers s ON s.id = ge.supplier_id
    LEFT JOIN item_categories ic ON ic.id = ge.item_category_id
    LEFT JOIN common_masters cm_cur ON cm_cur.id = ge.currency_master_id
    JOIN user_organization_memberships uom_access ON uom_access.organization_id = ge.organization_id
    WHERE ge.id = $1
      AND uom_access.user_id = $2
      AND uom_access.membership_status = 'active'
  `,

  findAuditHistory: `
    SELECT gal.id, gal.action, gal.previous_status, gal.new_status, gal.performed_at, gal.remarks, u.full_name AS performed_by_name
    FROM gate_entry_audit_log gal
    LEFT JOIN users u ON u.id = gal.performed_by
    WHERE gal.gate_entry_id = $1
    ORDER BY gal.performed_at ASC, gal.id ASC
  `,
} as const;
