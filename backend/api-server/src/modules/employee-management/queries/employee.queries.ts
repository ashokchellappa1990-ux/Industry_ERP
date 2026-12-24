// Dynamic ORDER BY is built from EMPLOYEE_LIST_SORTABLE_COLUMNS (a fixed, code-defined allowlist
// in employee.model.ts) - never from raw user input - per AGENTS.md's SQL safety rule. Every
// filter value itself is still a bound parameter.
//
// An employee always belongs to exactly one organization (no org-less "system" concept like
// roles), so access is a plain JOIN against user_organization_memberships, same convention as
// discount.queries.ts.

const EMPLOYEE_LIST_SELECT = `
  SELECT
    e.id, e.employee_code, e.full_name,
    o.id AS organization_id, o.organization_name, o.organization_code,
    e.branch_id, b.branch_name,
    e.department_id, dept.master_name AS department_name,
    e.designation_id, desig.master_name AS designation_name,
    e.employment_type_id, emptype.master_name AS employment_type_name,
    e.mobile_number, e.date_of_joining, e.employee_status, e.created_at
  FROM employees e
  JOIN organizations o ON o.id = e.organization_id
  JOIN branches b ON b.id = e.branch_id
  JOIN common_masters dept ON dept.id = e.department_id
  JOIN common_masters desig ON desig.id = e.designation_id
  JOIN common_masters emptype ON emptype.id = e.employment_type_id
  JOIN user_organization_memberships uom_access ON uom_access.organization_id = e.organization_id
  WHERE uom_access.user_id = $1
    AND uom_access.membership_status = 'active'
    AND ($2::text IS NULL OR
      e.employee_code ILIKE $2 OR e.full_name ILIKE $2 OR
      o.organization_name ILIKE $2 OR b.branch_name ILIKE $2)
    AND ($3::bigint IS NULL OR e.organization_id = $3::bigint)
    AND ($4::bigint IS NULL OR e.branch_id = $4::bigint)
    AND ($5::bigint IS NULL OR e.department_id = $5::bigint)
    AND ($6::varchar IS NULL OR e.employee_status = $6::varchar)
    AND ($7::date IS NULL OR e.date_of_joining >= $7::date)
    AND ($8::date IS NULL OR e.date_of_joining <= $8::date)
`;

const EMPLOYEE_LIST_COUNT = `
  SELECT COUNT(*)::int AS total
  FROM employees e
  JOIN organizations o ON o.id = e.organization_id
  JOIN branches b ON b.id = e.branch_id
  JOIN common_masters dept ON dept.id = e.department_id
  JOIN common_masters desig ON desig.id = e.designation_id
  JOIN common_masters emptype ON emptype.id = e.employment_type_id
  JOIN user_organization_memberships uom_access ON uom_access.organization_id = e.organization_id
  WHERE uom_access.user_id = $1
    AND uom_access.membership_status = 'active'
    AND ($2::text IS NULL OR
      e.employee_code ILIKE $2 OR e.full_name ILIKE $2 OR
      o.organization_name ILIKE $2 OR b.branch_name ILIKE $2)
    AND ($3::bigint IS NULL OR e.organization_id = $3::bigint)
    AND ($4::bigint IS NULL OR e.branch_id = $4::bigint)
    AND ($5::bigint IS NULL OR e.department_id = $5::bigint)
    AND ($6::varchar IS NULL OR e.employee_status = $6::varchar)
    AND ($7::date IS NULL OR e.date_of_joining >= $7::date)
    AND ($8::date IS NULL OR e.date_of_joining <= $8::date)
`;

const EMPLOYEE_COLUMNS = `
  id, organization_id, tenant_id, branch_id, employee_code, full_name, date_of_birth, gender,
  mobile_number, alternate_mobile_number, personal_email, department_id, designation_id,
  employment_type_id, date_of_joining, date_of_leaving, reporting_manager_id, employee_status,
  remarks, created_by, updated_by, created_at, updated_at
`;

export const EmployeeQueries = {
  // orderByColumn/direction come only from the fixed allowlist, interpolated directly (not bound -
  // there is no $N for them); $9/$10 are the bound LIMIT/OFFSET values.
  list: (orderByColumn: string, direction: 'ASC' | 'DESC') => `
    ${EMPLOYEE_LIST_SELECT}
    ORDER BY ${orderByColumn} ${direction}, e.id ASC
    LIMIT $9 OFFSET $10
  `,
  count: EMPLOYEE_LIST_COUNT,
  summaryCounts: `
    SELECT
      COUNT(*)::int AS total,
      COUNT(*) FILTER (WHERE e.employee_status = 'active')::int AS active,
      COUNT(*) FILTER (WHERE e.employee_status = 'inactive')::int AS inactive
    FROM employees e
    JOIN user_organization_memberships uom ON uom.organization_id = e.organization_id
    WHERE uom.user_id = $1
      AND uom.membership_status = 'active'
  `,
  create: `
    INSERT INTO employees (
      organization_id, branch_id, employee_code, full_name, date_of_birth, gender, mobile_number,
      alternate_mobile_number, personal_email, department_id, designation_id, employment_type_id,
      date_of_joining, date_of_leaving, reporting_manager_id, remarks, created_by, updated_by
    )
    VALUES (
      $1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $17
    )
    RETURNING ${EMPLOYEE_COLUMNS}
  `,
  update: `
    UPDATE employees
    SET branch_id = $2, employee_code = $3, full_name = $4, date_of_birth = $5, gender = $6,
      mobile_number = $7, alternate_mobile_number = $8, personal_email = $9, department_id = $10,
      designation_id = $11, employment_type_id = $12, date_of_joining = $13, date_of_leaving = $14,
      reporting_manager_id = $15, remarks = $16, employee_status = $17, updated_by = $18, updated_at = CURRENT_TIMESTAMP
    WHERE id = $1
    RETURNING ${EMPLOYEE_COLUMNS}
  `,
  updateStatus: `
    UPDATE employees
    SET employee_status = $2, updated_by = $3, updated_at = CURRENT_TIMESTAMP
    WHERE id = $1
    RETURNING ${EMPLOYEE_COLUMNS}
  `,
  findListItemById: `
    SELECT
      e.id, e.employee_code, e.full_name,
      o.id AS organization_id, o.organization_name, o.organization_code,
      e.branch_id, b.branch_name,
      e.department_id, dept.master_name AS department_name,
      e.designation_id, desig.master_name AS designation_name,
      e.employment_type_id, emptype.master_name AS employment_type_name,
      e.mobile_number, e.date_of_joining, e.employee_status, e.created_at
    FROM employees e
    JOIN organizations o ON o.id = e.organization_id
    JOIN branches b ON b.id = e.branch_id
    JOIN common_masters dept ON dept.id = e.department_id
    JOIN common_masters desig ON desig.id = e.designation_id
    JOIN common_masters emptype ON emptype.id = e.employment_type_id
    WHERE e.id = $1
  `,
  findById: `
    SELECT ${EMPLOYEE_COLUMNS}
    FROM employees
    WHERE id = $1
  `,
  // Authorization check: is the employee's owning organization one the user has an active
  // membership in? Used before any read/write on a specific employee id.
  findByIdForUser: `
    SELECT e.id, e.organization_id, e.tenant_id, e.branch_id, e.employee_code, e.full_name,
      e.date_of_birth, e.gender, e.mobile_number, e.alternate_mobile_number, e.personal_email,
      e.department_id, e.designation_id, e.employment_type_id, e.date_of_joining, e.date_of_leaving,
      e.reporting_manager_id, e.employee_status, e.remarks, e.created_by, e.updated_by,
      e.created_at, e.updated_at
    FROM employees e
    JOIN user_organization_memberships uom ON uom.organization_id = e.organization_id
    WHERE e.id = $1
      AND uom.user_id = $2
      AND uom.membership_status = 'active'
  `,
  // Fully name-resolved detail for the View page.
  findViewDetailById: `
    SELECT
      e.id, e.organization_id, o.organization_name, o.organization_code,
      e.branch_id, b.branch_name,
      e.employee_code, e.full_name, e.date_of_birth, e.gender,
      e.mobile_number, e.alternate_mobile_number, e.personal_email,
      e.department_id, dept.master_name AS department_name,
      e.designation_id, desig.master_name AS designation_name,
      e.employment_type_id, emptype.master_name AS employment_type_name,
      e.date_of_joining, e.date_of_leaving,
      e.reporting_manager_id, mgr.full_name AS reporting_manager_name,
      e.employee_status, e.remarks, e.created_at, e.updated_at
    FROM employees e
    JOIN organizations o ON o.id = e.organization_id
    JOIN branches b ON b.id = e.branch_id
    JOIN common_masters dept ON dept.id = e.department_id
    JOIN common_masters desig ON desig.id = e.designation_id
    JOIN common_masters emptype ON emptype.id = e.employment_type_id
    LEFT JOIN employees mgr ON mgr.id = e.reporting_manager_id
    WHERE e.id = $1
  `,
  // Authorization + business-rule check for employee creation/edit: is this organization one the
  // user actually has an active membership in, and what is its current status? Same convention as
  // discount.queries.ts/role.queries.ts.
  findAccessibleOrganizationForUser: `
    SELECT o.id, o.organization_code, o.organization_name, o.organization_status
    FROM organizations o
    JOIN user_organization_memberships uom ON uom.organization_id = o.id
    WHERE o.id = $1
      AND uom.user_id = $2
      AND uom.membership_status = 'active'
  `,
  // Branch scope check: the chosen branch must belong to the same organization as the employee.
  findBranchById: `
    SELECT id, organization_id, branch_name, branch_status
    FROM branches
    WHERE id = $1
  `,
  // Reporting-manager scope check: the chosen manager must be an employee of the same organization.
  findEmployeeOrgCheckById: `
    SELECT id, organization_id, employee_status
    FROM employees
    WHERE id = $1
  `,
  // Options for the Reporting Manager picker - active employees in the organization, excluding a
  // given id (self, in edit mode). Mirrors branch.queries.ts's findActiveByOrganizationIdExcludingSelf.
  listEmployeeOptions: `
    SELECT id, employee_code, full_name
    FROM employees
    WHERE organization_id = $1
      AND employee_status = 'active'
      AND ($2::bigint IS NULL OR id <> $2::bigint)
    ORDER BY full_name ASC
  `,
  findAddressByEmployeeId: `
    SELECT address_line_1, address_line_2, country_code, state_id, district, city, postal_code
    FROM addresses
    WHERE employee_id = $1
  `,
  findContactByEmployeeId: `
    SELECT contact_person, designation, mobile_number, alternate_mobile_number, email
    FROM contacts
    WHERE employee_id = $1
  `,
  insertAddress: `
    INSERT INTO addresses (employee_id, address_line_1, address_line_2, country_code, state_id, district, city, postal_code, is_primary)
    VALUES ($1, $2, $3, $4, $5, $6, $7, $8, TRUE)
  `,
  insertContact: `
    INSERT INTO contacts (employee_id, contact_person, designation, mobile_number, alternate_mobile_number, email, is_primary)
    VALUES ($1, $2, $3, $4, $5, $6, TRUE)
  `,
  deleteAddressByEmployeeId: `
    DELETE FROM addresses WHERE employee_id = $1
  `,
  deleteContactByEmployeeId: `
    DELETE FROM contacts WHERE employee_id = $1
  `,
} as const;
