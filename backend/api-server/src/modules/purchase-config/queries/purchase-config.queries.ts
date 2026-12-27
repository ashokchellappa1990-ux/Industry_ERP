// Authorization check used before any read/write - is this organization one the caller actually
// has an active membership in? Same convention every other module's own query file re-implements
// (see general-settings.queries.ts's own copy).
const FIND_ACCESSIBLE_ORGANIZATION_FOR_USER = `
  SELECT o.id, o.organization_code, o.organization_name, o.organization_status, o.tenant_id
  FROM organizations o
  JOIN user_organization_memberships uom ON uom.organization_id = o.id
  WHERE o.id = $1
    AND uom.user_id = $2
    AND uom.membership_status = 'active'
`;

const FIND_BY_ORGANIZATION_ID = `
  SELECT id, organization_id, enable_transit_pass, transit_pass_rate_per_kg, created_at, updated_at
  FROM purchase_configs
  WHERE organization_id = $1
`;

// Bootstraps a default row (Transit Pass enabled, rate 0) the first time an organization is read
// or written - idempotent, so safe to call unconditionally before every SELECT.
const ENSURE_DEFAULT_ROW = `
  INSERT INTO purchase_configs (organization_id, tenant_id, enable_transit_pass, transit_pass_rate_per_kg, created_by, updated_by)
  SELECT $1, o.tenant_id, TRUE, 0, $2, $2
  FROM organizations o
  WHERE o.id = $1
  ON CONFLICT (organization_id) DO NOTHING
`;

const UPDATE_CONFIG = `
  UPDATE purchase_configs
  SET enable_transit_pass = $2, transit_pass_rate_per_kg = $3, updated_by = $4, updated_at = CURRENT_TIMESTAMP
  WHERE organization_id = $1
  RETURNING id
`;

export const PurchaseConfigQueries = {
  findAccessibleOrganizationForUser: FIND_ACCESSIBLE_ORGANIZATION_FOR_USER,
  findByOrganizationId: FIND_BY_ORGANIZATION_ID,
  ensureDefaultRow: ENSURE_DEFAULT_ROW,
  updateConfig: UPDATE_CONFIG,
} as const;
