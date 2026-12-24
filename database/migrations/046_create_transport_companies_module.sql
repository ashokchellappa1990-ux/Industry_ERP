-- Transport Company Master module: master data for logistics vendors / hired transporters,
-- referenced from Vehicle Master (migration 047) and, in future milestones, Load Dispatch, Gate
-- Entry and Weighment screens. Pure master-data definition only.
--
-- A lightweight master, same shape as every other simple master (Supplier/Customer/Item): one
-- table, organization+tenant scoped, optional branch ("Associated With") scope, a status
-- lifecycle - no child tables, no common_masters entries needed (there is no fixed/extensible
-- lookup list here, just free-form company details).

CREATE TABLE transport_companies (
  id BIGSERIAL,
  organization_id BIGINT NOT NULL,
  tenant_id BIGINT NOT NULL,
  branch_id BIGINT,
  transport_company_code VARCHAR(40) NOT NULL,
  transport_company_name VARCHAR(150) NOT NULL,
  contact_person VARCHAR(150),
  phone VARCHAR(20),
  gstin VARCHAR(20),
  address VARCHAR(400),
  transport_company_status VARCHAR(20) NOT NULL DEFAULT 'active',
  remarks VARCHAR(500),
  created_by BIGINT,
  updated_by BIGINT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT pk_transport_companies PRIMARY KEY (id),
  CONSTRAINT uq_transport_companies_org_code UNIQUE (organization_id, transport_company_code),
  CONSTRAINT ck_transport_companies_status CHECK (transport_company_status IN ('active', 'inactive')),
  CONSTRAINT fk_transport_companies_organization FOREIGN KEY (organization_id) REFERENCES organizations (id) ON DELETE RESTRICT,
  CONSTRAINT fk_transport_companies_tenant FOREIGN KEY (tenant_id) REFERENCES tenants (id) ON DELETE RESTRICT,
  CONSTRAINT fk_transport_companies_branch FOREIGN KEY (branch_id) REFERENCES branches (id) ON DELETE RESTRICT,
  CONSTRAINT fk_transport_companies_created_by FOREIGN KEY (created_by) REFERENCES users (id) ON DELETE SET NULL,
  CONSTRAINT fk_transport_companies_updated_by FOREIGN KEY (updated_by) REFERENCES users (id) ON DELETE SET NULL
);

COMMENT ON TABLE transport_companies IS 'Logistics vendor / hired transporter master, referenced from Vehicle Master and future Load Dispatch/Gate Entry/Weighment screens. branch_id is nullable: NULL means available to the whole organization, same "Associated With" pattern as every other module.';
COMMENT ON COLUMN transport_companies.gstin IS 'Free-text GSTIN, not validated against the Indian-tax-id format at this layer - kept simple, matching the feature spec.';

CREATE INDEX idx_transport_companies_organization_id ON transport_companies (organization_id);
CREATE INDEX idx_transport_companies_tenant_id ON transport_companies (tenant_id);
CREATE INDEX idx_transport_companies_branch_id ON transport_companies (branch_id);
CREATE INDEX idx_transport_companies_status ON transport_companies (transport_company_status);

CREATE OR REPLACE FUNCTION sync_transport_company_tenant_id()
RETURNS TRIGGER AS $$
BEGIN
  SELECT tenant_id INTO NEW.tenant_id FROM organizations WHERE id = NEW.organization_id;

  IF NEW.tenant_id IS NULL THEN
    RAISE EXCEPTION 'organization % does not exist', NEW.organization_id;
  END IF;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_transport_companies_sync_tenant
  BEFORE INSERT OR UPDATE OF organization_id ON transport_companies
  FOR EACH ROW
  EXECUTE FUNCTION sync_transport_company_tenant_id();
