CREATE TABLE tenants (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_code VARCHAR(50) NOT NULL,
    tenant_name VARCHAR(255) NOT NULL,
    tenant_status VARCHAR(20) NOT NULL DEFAULT 'active'
        CHECK (tenant_status IN ('active', 'inactive', 'suspended')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

ALTER TABLE tenants ADD CONSTRAINT uq_tenants_tenant_code UNIQUE (tenant_code);

COMMENT ON TABLE tenants IS 'Top-level customer boundary. Created only by the future organization onboarding process - no tenant rows are created by this migration.';
