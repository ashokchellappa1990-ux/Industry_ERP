-- User Master: an ADMIN can now create additional users scoped to their own organization and
-- assign them a role. This migration adds the one new column that flow needs, plus the matching
-- USER permission catalog row (same shape as 051_add_employee_permission_catalog.sql) - no new
-- tables, since users/user_credentials/user_organization_memberships/roles already exist.

-- An admin sets a temporary password directly on the create form (there is no email/invite-link
-- infrastructure yet); this flags that the user must change it on their first login. Defaults to
-- FALSE so self-registered accounts (which already choose their own password) are unaffected.
ALTER TABLE user_credentials ADD COLUMN must_change_password BOOLEAN NOT NULL DEFAULT FALSE;

INSERT INTO permissions (module_code, module_name, action_code, action_name, display_order) VALUES
  ('USER', 'User Master', 'VIEW', 'View', 1),
  ('USER', 'User Master', 'CREATE', 'Create', 2),
  ('USER', 'User Master', 'EDIT', 'Edit', 3),
  ('USER', 'User Master', 'STATUS_TOGGLE', 'Activate/Deactivate', 4)
ON CONFLICT (module_code, action_code) DO NOTHING;

INSERT INTO role_permissions (role_id, permission_id)
SELECT r.id, p.id
FROM roles r
CROSS JOIN permissions p
WHERE r.role_code = 'ADMIN'
  AND p.module_code = 'USER'
ON CONFLICT (role_id, permission_id) DO NOTHING;

INSERT INTO role_permissions (role_id, permission_id)
SELECT r.id, p.id
FROM roles r
CROSS JOIN permissions p
WHERE r.role_code = 'MEMBER'
  AND p.module_code = 'USER'
  AND p.action_code = 'VIEW'
ON CONFLICT (role_id, permission_id) DO NOTHING;
