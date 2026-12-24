const FIND_ACCESSIBLE_ORGANIZATION_FOR_USER = `
  SELECT o.id, o.organization_code, o.organization_name, o.organization_status, o.tenant_id
  FROM organizations o
  JOIN user_organization_memberships uom ON uom.organization_id = o.id
  WHERE o.id = $1
    AND uom.user_id = $2
    AND uom.membership_status = 'active'
`;

const LIST_BY_ORGANIZATION = `
  SELECT id, organization_id, transaction_code, transaction_name, prefix, separator, year_month_format,
    reset_frequency, number_width, current_reset_period, next_number, is_active, created_at, updated_at
  FROM ref_number_settings
  WHERE organization_id = $1
  ORDER BY transaction_name ASC
`;

const FIND_BY_ID_FOR_ORGANIZATION = `
  SELECT id, organization_id, transaction_code, transaction_name, prefix, separator, year_month_format,
    reset_frequency, number_width, current_reset_period, next_number, is_active, created_at, updated_at
  FROM ref_number_settings
  WHERE id = $1 AND organization_id = $2
`;

// Bootstraps a default row (empty prefix, '/' separator, FY format + FY-reset, width 6) for a
// transaction type the first time it is used for this organization - idempotent.
const ENSURE_DEFAULT_ROW = `
  INSERT INTO ref_number_settings (organization_id, tenant_id, transaction_code, transaction_name, prefix, created_by, updated_by)
  SELECT $1, o.tenant_id, $2, $3, $4, $5, $5
  FROM organizations o
  WHERE o.id = $1
  ON CONFLICT (organization_id, transaction_code) DO NOTHING
`;

// Single atomic statement: $3/$4/$5 are the three period tokens for the current instant (monthly,
// calendar-year, financial-year respectively), always computed by the caller regardless of which
// reset_frequency is actually configured - the CASE picks the one matching this row's own
// reset_frequency column, so no separate read-then-decide round trip is needed. NEVER always
// increments (never compares); current_reset_period is left NULL for NEVER since it's never read.
const INCREMENT_AND_GET = `
  UPDATE ref_number_settings
  SET next_number = CASE
      WHEN reset_frequency = 'NEVER' THEN next_number + 1
      WHEN reset_frequency = 'MONTHLY' AND current_reset_period = $3 THEN next_number + 1
      WHEN reset_frequency = 'CALENDAR_YEAR' AND current_reset_period = $4 THEN next_number + 1
      WHEN reset_frequency = 'FINANCIAL_YEAR' AND current_reset_period = $5 THEN next_number + 1
      ELSE 1
    END,
    current_reset_period = CASE reset_frequency
      WHEN 'MONTHLY' THEN $3
      WHEN 'CALENDAR_YEAR' THEN $4
      WHEN 'FINANCIAL_YEAR' THEN $5
      ELSE NULL
    END,
    updated_at = CURRENT_TIMESTAMP
  WHERE organization_id = $1 AND transaction_code = $2
  RETURNING next_number, prefix, separator, number_width, year_month_format
`;

const UPDATE_SETTINGS = `
  UPDATE ref_number_settings
  SET prefix = $3, separator = $4, year_month_format = $5, reset_frequency = $6, number_width = $7, is_active = $8,
      updated_by = $9, updated_at = CURRENT_TIMESTAMP
  WHERE id = $1 AND organization_id = $2
  RETURNING id
`;

export const RefNumberSettingQueries = {
  findAccessibleOrganizationForUser: FIND_ACCESSIBLE_ORGANIZATION_FOR_USER,
  listByOrganization: LIST_BY_ORGANIZATION,
  findByIdForOrganization: FIND_BY_ID_FOR_ORGANIZATION,
  ensureDefaultRow: ENSURE_DEFAULT_ROW,
  incrementAndGet: INCREMENT_AND_GET,
  updateSettings: UPDATE_SETTINGS,
} as const;
