-- Additional contacts for an organization, beyond the mandatory primary contact already stored
-- directly on `organizations` (primary_contact_person/business_email/mobile_number). Kept as a
-- child table, the same pattern as organization_addresses, so an organization can record any
-- number of extra contacts without altering the organizations table itself. Every row here is,
-- by definition, a non-primary contact - the organization's own columns remain the single source
-- of truth for "the" primary contact, so no is_primary flag is needed in this table.

CREATE TABLE organization_contacts (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID NOT NULL,
    contact_person VARCHAR(100) NOT NULL,
    email VARCHAR(255),
    mobile_number VARCHAR(20) NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

ALTER TABLE organization_contacts
  ADD CONSTRAINT fk_organization_contacts_organization FOREIGN KEY (organization_id) REFERENCES organizations (id) ON DELETE CASCADE;

CREATE INDEX idx_organization_contacts_organization_id ON organization_contacts (organization_id);

COMMENT ON TABLE organization_contacts IS 'Additional contacts recorded for an organization, beyond its mandatory primary contact stored on organizations itself.';
