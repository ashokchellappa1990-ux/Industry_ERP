-- No rows exist in user_organization_memberships yet (no onboarding flow has run against
-- production data), so this NOT NULL column can be added directly without a backfill step.

ALTER TABLE user_organization_memberships ADD COLUMN role_id UUID NOT NULL REFERENCES roles (id);

CREATE INDEX idx_user_organization_memberships_role_id ON user_organization_memberships (role_id);

COMMENT ON COLUMN user_organization_memberships.role_id IS 'References roles.id. Organization setup assigns ADMIN to the creating user; no other code path assigns a role yet.';
