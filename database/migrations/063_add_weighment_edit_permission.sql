-- First/Second Weighment gain a "view a single completed record" + "edit a completed record" UI
-- flow (user-requested) - VIEW already exists, this adds the missing EDIT action so completed
-- weighments can be corrected without re-litigating the CREATE permission's scope. ADMIN only,
-- matching every other module's own EDIT grant (MEMBER keeps VIEW-only, migration 060).

INSERT INTO permissions (module_code, module_name, action_code, action_name, display_order) VALUES
  ('FIRST_WEIGHMENT', 'First Weighment', 'EDIT', 'Edit', 3),
  ('SECOND_WEIGHMENT', 'Second Weighment', 'EDIT', 'Edit', 3)
ON CONFLICT (module_code, action_code) DO NOTHING;

INSERT INTO role_permissions (role_id, permission_id)
SELECT r.id, p.id
FROM roles r
CROSS JOIN permissions p
WHERE r.role_code = 'ADMIN'
  AND p.module_code IN ('FIRST_WEIGHMENT', 'SECOND_WEIGHMENT')
  AND p.action_code = 'EDIT'
ON CONFLICT (role_id, permission_id) DO NOTHING;
