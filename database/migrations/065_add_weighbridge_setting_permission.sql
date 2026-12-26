-- Settings -> Weighbridge Setting: a client-side-only Web Serial hardware diagnostic/test page
-- (connect/fetch a live weighbridge reading from the browser). It persists nothing of its own, so
-- there is no new data table here (AGENTS.md rule #8 is naturally satisfied) - only a permission
-- registry entry, gating sidebar visibility/route access like every other screen. VIEW-only: there
-- is no form to save, so no EDIT action makes sense.

INSERT INTO permissions (module_code, module_name, action_code, action_name, display_order) VALUES
  ('WEIGHBRIDGE_SETTING', 'Weighbridge Setting', 'VIEW', 'View', 1)
ON CONFLICT (module_code, action_code) DO NOTHING;

INSERT INTO role_permissions (role_id, permission_id)
SELECT r.id, p.id
FROM roles r
CROSS JOIN permissions p
WHERE r.role_code = 'ADMIN'
  AND p.module_code = 'WEIGHBRIDGE_SETTING'
ON CONFLICT (role_id, permission_id) DO NOTHING;

INSERT INTO role_permissions (role_id, permission_id)
SELECT r.id, p.id
FROM roles r
CROSS JOIN permissions p
WHERE r.role_code = 'MEMBER'
  AND p.module_code = 'WEIGHBRIDGE_SETTING'
  AND p.action_code = 'VIEW'
ON CONFLICT (role_id, permission_id) DO NOTHING;
