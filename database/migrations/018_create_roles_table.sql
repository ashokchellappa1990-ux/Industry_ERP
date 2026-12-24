-- Base table for the future authorization/RBAC module. Deliberately minimal for now: just a
-- named role an organization membership can carry. No permissions/role_permissions table yet -
-- that comes with the authorization module's own milestone. ADMIN is seeded here because
-- organization setup (see the organization module) assigns it to the creating user by default.

CREATE TABLE roles (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    role_code VARCHAR(50) NOT NULL,
    role_name VARCHAR(100) NOT NULL,
    description VARCHAR(255),
    is_system BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

ALTER TABLE roles ADD CONSTRAINT uq_roles_role_code UNIQUE (role_code);

COMMENT ON TABLE roles IS 'Base role table for the future authorization/RBAC module. is_system roles (ADMIN, MEMBER) are seeded by the platform and are not user-editable.';

INSERT INTO roles (role_code, role_name, description, is_system) VALUES
    ('ADMIN', 'Administrator', 'Full access to the organization. Assigned automatically to the user who creates it.', TRUE),
    ('MEMBER', 'Member', 'Standard member of the organization. Default role for future invited users.', TRUE)
ON CONFLICT (role_code) DO NOTHING;
