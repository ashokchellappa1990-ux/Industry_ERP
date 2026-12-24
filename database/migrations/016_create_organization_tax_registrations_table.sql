-- One row per tax type an organization has registered for (an org can hold GST and PAN at the
-- same time in India, for example), so this is a child table rather than columns on
-- `organizations` itself.

CREATE TABLE organization_tax_registrations (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID NOT NULL,
    tax_type_id UUID NOT NULL,
    registration_number VARCHAR(100),
    registration_status_id UUID NOT NULL,
    effective_date DATE,
    expiry_date DATE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

ALTER TABLE organization_tax_registrations
  ADD CONSTRAINT fk_organization_tax_registrations_organization FOREIGN KEY (organization_id) REFERENCES organizations (id) ON DELETE CASCADE;
ALTER TABLE organization_tax_registrations
  ADD CONSTRAINT fk_organization_tax_registrations_tax_type FOREIGN KEY (tax_type_id) REFERENCES common_masters (id) ON DELETE RESTRICT;
ALTER TABLE organization_tax_registrations
  ADD CONSTRAINT fk_organization_tax_registrations_status FOREIGN KEY (registration_status_id) REFERENCES common_masters (id) ON DELETE RESTRICT;

-- An organization cannot register the same tax type twice.
ALTER TABLE organization_tax_registrations
  ADD CONSTRAINT uq_organization_tax_registrations_org_tax_type UNIQUE (organization_id, tax_type_id);

ALTER TABLE organization_tax_registrations
  ADD CONSTRAINT ck_organization_tax_registrations_dates CHECK (expiry_date IS NULL OR effective_date IS NULL OR expiry_date > effective_date);

CREATE INDEX idx_organization_tax_registrations_organization_id ON organization_tax_registrations (organization_id);

COMMENT ON TABLE organization_tax_registrations IS 'Tax registrations held by an organization, one row per tax type. registration_number is nullable because a tax type with registrationRequired=false in its common_masters metadata may be selected without a registered number yet.';
