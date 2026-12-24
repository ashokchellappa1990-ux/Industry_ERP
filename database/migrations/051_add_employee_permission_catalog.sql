-- Employee Master (050) shipped without a matching row in the `permissions` registry (049) - a
-- plain oversight, not an intentional gap. This adds the missing EMPLOYEE row and re-runs 049's
-- own ADMIN-gets-everything / MEMBER-gets-view-only grants so the new permission is wired up the
-- same way as the other 11 modules. `ON CONFLICT DO NOTHING` on every statement makes this safe
-- to run alongside 049 in any order and idempotent if re-applied.

INSERT INTO permissions (module_code, module_name, action_code, action_name, display_order) VALUES
  ('EMPLOYEE', 'Employee Master', 'VIEW', 'View', 1),
  ('EMPLOYEE', 'Employee Master', 'CREATE', 'Create', 2),
  ('EMPLOYEE', 'Employee Master', 'EDIT', 'Edit', 3),
  ('EMPLOYEE', 'Employee Master', 'STATUS_TOGGLE', 'Activate/Deactivate', 4)
ON CONFLICT (module_code, action_code) DO NOTHING;

INSERT INTO role_permissions (role_id, permission_id)
SELECT r.id, p.id
FROM roles r
CROSS JOIN permissions p
WHERE r.role_code = 'ADMIN'
  AND p.module_code = 'EMPLOYEE'
ON CONFLICT (role_id, permission_id) DO NOTHING;

INSERT INTO role_permissions (role_id, permission_id)
SELECT r.id, p.id
FROM roles r
CROSS JOIN permissions p
WHERE r.role_code = 'MEMBER'
  AND p.module_code = 'EMPLOYEE'
  AND p.action_code = 'VIEW'
ON CONFLICT (role_id, permission_id) DO NOTHING;
