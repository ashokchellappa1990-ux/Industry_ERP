CREATE TABLE user_tenant_memberships (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL,
    tenant_id UUID NOT NULL,
    membership_status VARCHAR(20) NOT NULL DEFAULT 'active'
        CHECK (membership_status IN ('invited', 'active', 'suspended', 'removed')),
    joined_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

ALTER TABLE user_tenant_memberships
  ADD CONSTRAINT fk_user_tenant_memberships_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE;

ALTER TABLE user_tenant_memberships
  ADD CONSTRAINT fk_user_tenant_memberships_tenant FOREIGN KEY (tenant_id) REFERENCES tenants (id) ON DELETE RESTRICT;

-- Prevents duplicate memberships, and is the composite-FK target for
-- user_organization_memberships (009) - this is what makes "org membership requires tenant
-- membership" a database-enforced guarantee rather than an application-level check.
ALTER TABLE user_tenant_memberships
  ADD CONSTRAINT uq_user_tenant_memberships_user_tenant UNIQUE (user_id, tenant_id);

CREATE INDEX idx_user_tenant_memberships_tenant_id ON user_tenant_memberships (tenant_id);

COMMENT ON TABLE user_tenant_memberships IS 'Maps global users to tenants. A user may belong to multiple tenants; a tenant may have multiple users.';
