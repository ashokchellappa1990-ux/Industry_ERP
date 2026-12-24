-- User Master: optionally link a user's organization membership to that organization's employee
-- record (the `employees` table comment already anticipated this: "that link is added by a future
-- User Master feature"). Purely optional for now - a user account never requires a linked
-- employee, and nothing currently makes it mandatory.
ALTER TABLE user_organization_memberships ADD COLUMN employee_id BIGINT;

ALTER TABLE user_organization_memberships
  ADD CONSTRAINT fk_user_organization_memberships_employee
    FOREIGN KEY (employee_id) REFERENCES employees (id) ON DELETE SET NULL;

-- An employee may be linked to at most one user account within its own organization. Partial, so
-- the common case (no link at all) never collides on NULL.
CREATE UNIQUE INDEX uq_user_organization_memberships_employee
  ON user_organization_memberships (organization_id, employee_id)
  WHERE employee_id IS NOT NULL;
