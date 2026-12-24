// Dynamic ORDER BY is built from VEHICLE_LIST_SORTABLE_COLUMNS (a fixed, code-defined allowlist in
// vehicle.model.ts) - never from raw user input - per AGENTS.md's SQL safety rule. Every filter
// value itself is still a bound parameter.

const VEHICLE_LIST_SELECT = `
  SELECT
    v.id, v.vehicle_no,
    o.id AS organization_id, o.organization_name, o.organization_code,
    v.branch_id, b.branch_name,
    v.owner_type,
    v.vehicle_type_id, vt.master_name AS vehicle_type_name,
    v.capacity, v.capacity_unit,
    v.transport_company_id, tc.transport_company_name,
    v.vehicle_status, v.created_at
  FROM vehicles v
  JOIN organizations o ON o.id = v.organization_id
  LEFT JOIN branches b ON b.id = v.branch_id
  LEFT JOIN common_masters vt ON vt.id = v.vehicle_type_id
  LEFT JOIN transport_companies tc ON tc.id = v.transport_company_id
  JOIN user_organization_memberships uom_access ON uom_access.organization_id = v.organization_id
  WHERE uom_access.user_id = $1
    AND uom_access.membership_status = 'active'
    AND ($2::text IS NULL OR
      v.vehicle_no ILIKE $2 OR vt.master_name ILIKE $2 OR
      o.organization_name ILIKE $2 OR o.organization_code ILIKE $2)
    AND ($3::bigint IS NULL OR v.organization_id = $3::bigint)
    AND ($4::bigint IS NULL OR v.branch_id = $4::bigint)
    AND ($5::varchar IS NULL OR v.owner_type = $5::varchar)
    AND ($6::bigint IS NULL OR v.transport_company_id = $6::bigint)
    AND ($7::varchar IS NULL OR v.vehicle_status = $7::varchar)
    AND ($8::date IS NULL OR v.created_at::date >= $8::date)
    AND ($9::date IS NULL OR v.created_at::date <= $9::date)
`;

const VEHICLE_LIST_COUNT = `
  SELECT COUNT(*)::int AS total
  FROM vehicles v
  JOIN organizations o ON o.id = v.organization_id
  LEFT JOIN branches b ON b.id = v.branch_id
  LEFT JOIN common_masters vt ON vt.id = v.vehicle_type_id
  LEFT JOIN transport_companies tc ON tc.id = v.transport_company_id
  JOIN user_organization_memberships uom_access ON uom_access.organization_id = v.organization_id
  WHERE uom_access.user_id = $1
    AND uom_access.membership_status = 'active'
    AND ($2::text IS NULL OR
      v.vehicle_no ILIKE $2 OR vt.master_name ILIKE $2 OR
      o.organization_name ILIKE $2 OR o.organization_code ILIKE $2)
    AND ($3::bigint IS NULL OR v.organization_id = $3::bigint)
    AND ($4::bigint IS NULL OR v.branch_id = $4::bigint)
    AND ($5::varchar IS NULL OR v.owner_type = $5::varchar)
    AND ($6::bigint IS NULL OR v.transport_company_id = $6::bigint)
    AND ($7::varchar IS NULL OR v.vehicle_status = $7::varchar)
    AND ($8::date IS NULL OR v.created_at::date >= $8::date)
    AND ($9::date IS NULL OR v.created_at::date <= $9::date)
`;

// Fixed order used by both the INSERT/UPDATE statements below and the repository's params arrays -
// keep these in sync.
const VEHICLE_COLUMNS = `
  id, organization_id, tenant_id, branch_id, owner_type, vehicle_no, vehicle_type_id, vehicle_category,
  make, model, manufacturing_year, registration_date, vehicle_status, capacity, capacity_unit,
  number_of_axles, body_type_id, fuel_type_id, engine_number, chassis_number, colour,
  transport_company_id, contract_reference, effective_from, effective_to, rfid_tag_no, gps_device_id,
  fastag_id, registration_no, registration_valid_upto, insurance_no, insurance_valid_upto, fitness_no,
  fitness_valid_upto, pollution_no, pollution_valid_upto, permit_no, permit_valid_upto, remarks,
  created_by, updated_by, created_at, updated_at
`;

export const VehicleQueries = {
  // orderByColumn/direction come only from the fixed allowlist, interpolated directly (not bound -
  // there is no $N for them); $10/$11 are the bound LIMIT/OFFSET values.
  list: (orderByColumn: string, direction: 'ASC' | 'DESC') => `
    ${VEHICLE_LIST_SELECT}
    ORDER BY ${orderByColumn} ${direction}, v.id ASC
    LIMIT $10 OFFSET $11
  `,
  count: VEHICLE_LIST_COUNT,
  summaryCounts: `
    SELECT
      COUNT(*)::int AS total,
      COUNT(*) FILTER (WHERE v.vehicle_status = 'active')::int AS active,
      COUNT(*) FILTER (WHERE v.vehicle_status = 'inactive')::int AS inactive
    FROM vehicles v
    JOIN user_organization_memberships uom ON uom.organization_id = v.organization_id
    WHERE uom.user_id = $1
      AND uom.membership_status = 'active'
  `,
  // Params, in order: organizationId, branchId, ownerType, vehicleNo, vehicleTypeId, vehicleCategory,
  // make, model, manufacturingYear, registrationDate, capacity, capacityUnit, numberOfAxles,
  // bodyTypeId, fuelTypeId, engineNumber, chassisNumber, colour, transportCompanyId,
  // contractReference, effectiveFrom, effectiveTo, rfidTagNo, gpsDeviceId, fastagId, registrationNo,
  // registrationValidUpto, insuranceNo, insuranceValidUpto, fitnessNo, fitnessValidUpto, pollutionNo,
  // pollutionValidUpto, permitNo, permitValidUpto, remarks ($1-$36), then createdBy ($37, reused for
  // updated_by).
  create: `
    INSERT INTO vehicles (
      organization_id, branch_id, owner_type, vehicle_no, vehicle_type_id, vehicle_category, make,
      model, manufacturing_year, registration_date, capacity, capacity_unit, number_of_axles,
      body_type_id, fuel_type_id, engine_number, chassis_number, colour, transport_company_id,
      contract_reference, effective_from, effective_to, rfid_tag_no, gps_device_id, fastag_id,
      registration_no, registration_valid_upto, insurance_no, insurance_valid_upto, fitness_no,
      fitness_valid_upto, pollution_no, pollution_valid_upto, permit_no, permit_valid_upto, remarks,
      created_by, updated_by
    )
    VALUES (
      $1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19, $20, $21,
      $22, $23, $24, $25, $26, $27, $28, $29, $30, $31, $32, $33, $34, $35, $36, $37, $37
    )
    RETURNING ${VEHICLE_COLUMNS}
  `,
  // Params, in order: id ($1), then the same 36 fields as create ($2-$37), then vehicleStatus ($38),
  // updatedBy ($39).
  update: `
    UPDATE vehicles
    SET branch_id = $2, owner_type = $3, vehicle_no = $4, vehicle_type_id = $5, vehicle_category = $6,
      make = $7, model = $8, manufacturing_year = $9, registration_date = $10, capacity = $11,
      capacity_unit = $12, number_of_axles = $13, body_type_id = $14, fuel_type_id = $15,
      engine_number = $16, chassis_number = $17, colour = $18, transport_company_id = $19,
      contract_reference = $20, effective_from = $21, effective_to = $22, rfid_tag_no = $23,
      gps_device_id = $24, fastag_id = $25, registration_no = $26, registration_valid_upto = $27,
      insurance_no = $28, insurance_valid_upto = $29, fitness_no = $30, fitness_valid_upto = $31,
      pollution_no = $32, pollution_valid_upto = $33, permit_no = $34, permit_valid_upto = $35,
      remarks = $36, vehicle_status = $37, updated_by = $38, updated_at = CURRENT_TIMESTAMP
    WHERE id = $1
    RETURNING ${VEHICLE_COLUMNS}
  `,
  updateStatus: `
    UPDATE vehicles
    SET vehicle_status = $2, updated_by = $3, updated_at = CURRENT_TIMESTAMP
    WHERE id = $1
    RETURNING ${VEHICLE_COLUMNS}
  `,
  findListItemById: `
    SELECT
      v.id, v.vehicle_no,
      o.id AS organization_id, o.organization_name, o.organization_code,
      v.branch_id, b.branch_name,
      v.owner_type,
      v.vehicle_type_id, vt.master_name AS vehicle_type_name,
      v.capacity, v.capacity_unit,
      v.transport_company_id, tc.transport_company_name,
      v.vehicle_status, v.created_at
    FROM vehicles v
    JOIN organizations o ON o.id = v.organization_id
    LEFT JOIN branches b ON b.id = v.branch_id
    LEFT JOIN common_masters vt ON vt.id = v.vehicle_type_id
    LEFT JOIN transport_companies tc ON tc.id = v.transport_company_id
    WHERE v.id = $1
  `,
  findById: `
    SELECT ${VEHICLE_COLUMNS}
    FROM vehicles
    WHERE id = $1
  `,
  // Authorization check: is the vehicle's owning organization one the user has an active
  // membership in? Used before any read/write on a specific vehicle id.
  findByIdForUser: `
    SELECT v.id, v.organization_id, v.tenant_id, v.branch_id, v.owner_type, v.vehicle_no,
      v.vehicle_type_id, v.vehicle_category, v.make, v.model, v.manufacturing_year, v.registration_date,
      v.vehicle_status, v.capacity, v.capacity_unit, v.number_of_axles, v.body_type_id, v.fuel_type_id,
      v.engine_number, v.chassis_number, v.colour, v.transport_company_id, v.contract_reference,
      v.effective_from, v.effective_to, v.rfid_tag_no, v.gps_device_id, v.fastag_id, v.registration_no,
      v.registration_valid_upto, v.insurance_no, v.insurance_valid_upto, v.fitness_no,
      v.fitness_valid_upto, v.pollution_no, v.pollution_valid_upto, v.permit_no, v.permit_valid_upto,
      v.remarks, v.created_by, v.updated_by, v.created_at, v.updated_at
    FROM vehicles v
    JOIN user_organization_memberships uom ON uom.organization_id = v.organization_id
    WHERE v.id = $1
      AND uom.user_id = $2
      AND uom.membership_status = 'active'
  `,
  // Authorization + business-rule check for vehicle creation/edit: is this organization one the
  // user actually has an active membership in, and what is its current status?
  findAccessibleOrganizationForUser: `
    SELECT o.id, o.organization_code, o.organization_name, o.organization_status
    FROM organizations o
    JOIN user_organization_memberships uom ON uom.organization_id = o.id
    WHERE o.id = $1
      AND uom.user_id = $2
      AND uom.membership_status = 'active'
  `,
  // Branch scope check for the "Associated With: Specific Branch" case: the chosen branch must
  // belong to the same organization as the vehicle.
  findBranchById: `
    SELECT id, organization_id, branch_name, branch_status
    FROM branches
    WHERE id = $1
  `,
  // Read-only existence/ownership check against the Transport Company module's own table - mirrors
  // how discount.queries.ts reads customers/items directly rather than going through another
  // module's repository class (AGENTS.md rule #5 is about cross-module writes, not reads).
  findTransportCompanyById: `
    SELECT id, organization_id, transport_company_name, transport_company_status
    FROM transport_companies
    WHERE id = $1
  `,
} as const;
