export const AuthorizationQueries = {
  hasPermission: `
    SELECT 1
    FROM user_organization_memberships uom
    JOIN role_permissions rp ON rp.role_id = uom.role_id
    JOIN permissions p ON p.id = rp.permission_id
    WHERE uom.user_id = $1
      AND uom.organization_id = $2
      AND uom.membership_status = 'active'
      AND p.module_code = $3
      AND p.action_code = $4
    LIMIT 1
  `,
  hasAnyPermission: `
    SELECT 1
    FROM user_organization_memberships uom
    JOIN role_permissions rp ON rp.role_id = uom.role_id
    JOIN permissions p ON p.id = rp.permission_id
    WHERE uom.user_id = $1
      AND uom.membership_status = 'active'
      AND p.module_code = $2
      AND p.action_code = $3
    LIMIT 1
  `,
  listPermissions: `
    SELECT p.module_code, p.action_code
    FROM user_organization_memberships uom
    JOIN role_permissions rp ON rp.role_id = uom.role_id
    JOIN permissions p ON p.id = rp.permission_id
    WHERE uom.user_id = $1
      AND uom.organization_id = $2
      AND uom.membership_status = 'active'
  `,
} as const;
