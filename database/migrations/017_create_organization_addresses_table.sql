-- Kept as a child table (rather than columns on `organizations`) so it can grow to support
-- billing/operating addresses later without another migration touching `organizations` itself.

CREATE TABLE organization_addresses (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID NOT NULL,
    address_type_id UUID NOT NULL,
    address_line_1 VARCHAR(150) NOT NULL,
    address_line_2 VARCHAR(150),
    country_code VARCHAR(2) NOT NULL,
    state_id UUID NOT NULL,
    city VARCHAR(100) NOT NULL,
    postal_code VARCHAR(20) NOT NULL,
    landmark VARCHAR(150),
    is_primary BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

ALTER TABLE organization_addresses
  ADD CONSTRAINT fk_organization_addresses_organization FOREIGN KEY (organization_id) REFERENCES organizations (id) ON DELETE CASCADE;
ALTER TABLE organization_addresses
  ADD CONSTRAINT fk_organization_addresses_address_type FOREIGN KEY (address_type_id) REFERENCES common_masters (id) ON DELETE RESTRICT;
ALTER TABLE organization_addresses
  ADD CONSTRAINT fk_organization_addresses_country FOREIGN KEY (country_code) REFERENCES countries (iso2) ON DELETE RESTRICT;
ALTER TABLE organization_addresses
  ADD CONSTRAINT fk_organization_addresses_state FOREIGN KEY (state_id) REFERENCES common_masters (id) ON DELETE RESTRICT;

CREATE INDEX idx_organization_addresses_organization_id ON organization_addresses (organization_id);
CREATE INDEX idx_organization_addresses_state_id ON organization_addresses (state_id);

-- Only one primary address per organization. A partial unique index (rather than a plain
-- UNIQUE(organization_id, is_primary)) allows unlimited non-primary addresses per organization.
CREATE UNIQUE INDEX uq_organization_addresses_org_primary ON organization_addresses (organization_id) WHERE is_primary;

COMMENT ON TABLE organization_addresses IS 'Addresses held by an organization. Only one row per organization may have is_primary = true, enforced by uq_organization_addresses_org_primary.';
