// Authorization check used before any read/write - is this organization one the caller actually
// has an active membership in? Same convention every other module's own query file re-implements
// (see user-management.queries.ts's own copy).
const FIND_ACCESSIBLE_ORGANIZATION_FOR_USER = `
  SELECT o.id, o.organization_code, o.organization_name, o.organization_status, o.tenant_id
  FROM organizations o
  JOIN user_organization_memberships uom ON uom.organization_id = o.id
  WHERE o.id = $1
    AND uom.user_id = $2
    AND uom.membership_status = 'active'
`;

const FIND_BY_ORGANIZATION_ID = `
  SELECT
    gs.id, gs.organization_id,
    gs.default_currency_master_id, cm_currency.master_code AS currency_code, cm_currency.master_name AS currency_name, cm_currency.metadata AS currency_metadata,
    gs.number_format_id, cm_format.master_code AS number_format_code, cm_format.master_name AS number_format_sample,
    gs.qty_decimal_places, gs.value_decimal_places, gs.created_at, gs.updated_at
  FROM general_settings gs
  JOIN common_masters cm_currency ON cm_currency.id = gs.default_currency_master_id
  JOIN common_masters cm_format ON cm_format.id = gs.number_format_id
  WHERE gs.organization_id = $1
`;

// Bootstraps a default row (INR / EN_IN / 2 / 2 decimals) the first time an organization is read
// or written - idempotent, so safe to call unconditionally before every SELECT.
const ENSURE_DEFAULT_ROW = `
  INSERT INTO general_settings (organization_id, tenant_id, default_currency_master_id, number_format_id, qty_decimal_places, value_decimal_places, created_by, updated_by)
  SELECT $1, o.tenant_id,
    (SELECT id FROM common_masters WHERE master_type = 'CURRENCY' AND master_code = 'INR'),
    (SELECT id FROM common_masters WHERE master_type = 'NUMBER_FORMAT' AND master_code = 'EN_IN'),
    2, 2, $2, $2
  FROM organizations o
  WHERE o.id = $1
  ON CONFLICT (organization_id) DO NOTHING
`;

const UPDATE_SETTINGS = `
  UPDATE general_settings
  SET default_currency_master_id = $2, number_format_id = $3, qty_decimal_places = $4, value_decimal_places = $5,
      updated_by = $6, updated_at = CURRENT_TIMESTAMP
  WHERE organization_id = $1
  RETURNING id
`;

export const GeneralSettingsQueries = {
  findAccessibleOrganizationForUser: FIND_ACCESSIBLE_ORGANIZATION_FOR_USER,
  findByOrganizationId: FIND_BY_ORGANIZATION_ID,
  ensureDefaultRow: ENSURE_DEFAULT_ROW,
  updateSettings: UPDATE_SETTINGS,
} as const;
