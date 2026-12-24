CREATE TABLE user_organization_memberships (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL,
    organization_id UUID NOT NULL,
    -- Denormalized from organizations.tenant_id, auto-populated below by trigger. The
    -- application never sets this directly - it exists only so the composite foreign key
    -- below can enforce "this user must already have a tenant membership for this
    -- organization's tenant" at the database level.
    tenant_id UUID NOT NULL,
    membership_status VARCHAR(20) NOT NULL DEFAULT 'active'
        CHECK (membership_status IN ('invited', 'active', 'suspended', 'removed')),
    joined_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

ALTER TABLE user_organization_memberships
  ADD CONSTRAINT fk_user_organization_memberships_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE;

ALTER TABLE user_organization_memberships
  ADD CONSTRAINT fk_user_organization_memberships_organization FOREIGN KEY (organization_id) REFERENCES organizations (id) ON DELETE CASCADE;

-- The consistency guarantee: an org-membership row can only exist if a matching
-- (user_id, tenant_id) row already exists in user_tenant_memberships. RESTRICT on delete:
-- a tenant membership cannot be removed while org memberships still depend on it - the
-- caller must remove the org memberships first.
ALTER TABLE user_organization_memberships
  ADD CONSTRAINT fk_user_organization_memberships_tenant_membership
    FOREIGN KEY (user_id, tenant_id) REFERENCES user_tenant_memberships (user_id, tenant_id) ON DELETE RESTRICT;

ALTER TABLE user_organization_memberships
  ADD CONSTRAINT uq_user_organization_memberships_user_org UNIQUE (user_id, organization_id);

CREATE INDEX idx_user_organization_memberships_organization_id ON user_organization_memberships (organization_id);
CREATE INDEX idx_user_organization_memberships_tenant_id ON user_organization_memberships (tenant_id);

CREATE OR REPLACE FUNCTION sync_user_organization_membership_tenant_id()
RETURNS TRIGGER AS $$
BEGIN
  SELECT tenant_id INTO NEW.tenant_id FROM organizations WHERE id = NEW.organization_id;

  IF NEW.tenant_id IS NULL THEN
    RAISE EXCEPTION 'organization % does not exist', NEW.organization_id;
  END IF;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_user_organization_memberships_sync_tenant
  BEFORE INSERT OR UPDATE OF organization_id ON user_organization_memberships
  FOR EACH ROW
  EXECUTE FUNCTION sync_user_organization_membership_tenant_id();

COMMENT ON TABLE user_organization_memberships IS 'Maps global users to organizations. tenant_id is derived (trigger-maintained) from the organization and is what the fk_user_organization_memberships_tenant_membership composite foreign key uses to guarantee the user already has a tenant membership for that tenant - membership_status itself is not checked by this constraint, only existence; that status gate belongs to the future onboarding service layer.';
