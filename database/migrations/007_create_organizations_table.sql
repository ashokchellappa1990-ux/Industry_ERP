CREATE TABLE organizations (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL,
    organization_code VARCHAR(50) NOT NULL,
    organization_name VARCHAR(255) NOT NULL,
    organization_status VARCHAR(20) NOT NULL DEFAULT 'active'
        CHECK (organization_status IN ('active', 'inactive')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

ALTER TABLE organizations
  ADD CONSTRAINT fk_organizations_tenant FOREIGN KEY (tenant_id) REFERENCES tenants (id) ON DELETE RESTRICT;

-- Organization code uniqueness is scoped to its tenant, not global.
ALTER TABLE organizations
  ADD CONSTRAINT uq_organizations_tenant_code UNIQUE (tenant_id, organization_code);

CREATE INDEX idx_organizations_tenant_id ON organizations (tenant_id);

COMMENT ON TABLE organizations IS 'Individual legal/business organization under a tenant. ON DELETE RESTRICT on tenant_id: a tenant with organizations cannot be deleted without explicit cleanup first.';
