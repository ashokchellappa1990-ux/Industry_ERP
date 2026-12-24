-- Extends the shared addresses/contacts tables (introduced in migration 036 for organizations,
-- branches and suppliers) to also cover warehouses, replacing the single inline address/contact
-- columns warehouses previously had. This lets a warehouse capture multiple addresses and
-- multiple contacts, matching organizations/branches/suppliers. Warehouses have no tax
-- registration concept, so tax_registrations is left untouched.

ALTER TABLE addresses ADD COLUMN warehouse_id BIGINT REFERENCES warehouses(id) ON DELETE CASCADE;
ALTER TABLE contacts ADD COLUMN warehouse_id BIGINT REFERENCES warehouses(id) ON DELETE CASCADE;

ALTER TABLE addresses DROP CONSTRAINT ck_addresses_owner;
ALTER TABLE addresses ADD CONSTRAINT ck_addresses_owner CHECK (
  (CASE WHEN organization_id IS NOT NULL THEN 1 ELSE 0 END) +
  (CASE WHEN branch_id IS NOT NULL THEN 1 ELSE 0 END) +
  (CASE WHEN supplier_id IS NOT NULL THEN 1 ELSE 0 END) +
  (CASE WHEN warehouse_id IS NOT NULL THEN 1 ELSE 0 END) = 1
);

ALTER TABLE contacts DROP CONSTRAINT ck_contacts_owner;
ALTER TABLE contacts ADD CONSTRAINT ck_contacts_owner CHECK (
  (CASE WHEN organization_id IS NOT NULL THEN 1 ELSE 0 END) +
  (CASE WHEN branch_id IS NOT NULL THEN 1 ELSE 0 END) +
  (CASE WHEN supplier_id IS NOT NULL THEN 1 ELSE 0 END) +
  (CASE WHEN warehouse_id IS NOT NULL THEN 1 ELSE 0 END) = 1
);

CREATE INDEX idx_addresses_warehouse_id ON addresses(warehouse_id);
CREATE INDEX idx_contacts_warehouse_id ON contacts(warehouse_id);
CREATE UNIQUE INDEX uq_addresses_warehouse_primary ON addresses(warehouse_id) WHERE is_primary AND warehouse_id IS NOT NULL;
CREATE UNIQUE INDEX uq_contacts_warehouse_primary ON contacts(warehouse_id) WHERE is_primary AND warehouse_id IS NOT NULL;

CREATE OR REPLACE FUNCTION sync_owner_tenant_id()
RETURNS TRIGGER AS $$
BEGIN
  IF NEW.organization_id IS NOT NULL THEN
    SELECT tenant_id INTO NEW.tenant_id FROM organizations WHERE id = NEW.organization_id;
  ELSIF NEW.branch_id IS NOT NULL THEN
    SELECT tenant_id INTO NEW.tenant_id FROM branches WHERE id = NEW.branch_id;
  ELSIF NEW.supplier_id IS NOT NULL THEN
    SELECT tenant_id INTO NEW.tenant_id FROM suppliers WHERE id = NEW.supplier_id;
  ELSIF NEW.warehouse_id IS NOT NULL THEN
    SELECT tenant_id INTO NEW.tenant_id FROM warehouses WHERE id = NEW.warehouse_id;
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER trg_addresses_sync_tenant ON addresses;
CREATE TRIGGER trg_addresses_sync_tenant
  BEFORE INSERT OR UPDATE OF organization_id, branch_id, supplier_id, warehouse_id ON addresses
  FOR EACH ROW EXECUTE FUNCTION sync_owner_tenant_id();

DROP TRIGGER trg_contacts_sync_tenant ON contacts;
CREATE TRIGGER trg_contacts_sync_tenant
  BEFORE INSERT OR UPDATE OF organization_id, branch_id, supplier_id, warehouse_id ON contacts
  FOR EACH ROW EXECUTE FUNCTION sync_owner_tenant_id();

-- Each warehouse's single inline address/contact fields become one row each in the shared
-- tables (contact was already optional for warehouses, so only migrate when actually present).
INSERT INTO addresses (warehouse_id, tenant_id, address_line_1, address_line_2, country_code, state_id, district, city, postal_code, is_primary, created_at, updated_at)
SELECT id, tenant_id, address_line_1, address_line_2, country_code, state_id, district, city, postal_code, true, created_at, updated_at
FROM warehouses;

INSERT INTO contacts (warehouse_id, tenant_id, contact_person, mobile_number, email, landline_number, is_primary, created_at, updated_at)
SELECT id, tenant_id, contact_person, mobile_number, email, landline_number, true, created_at, updated_at
FROM warehouses
WHERE contact_person IS NOT NULL;

-- Drop the now-superseded inline columns (dropping a column automatically drops its own
-- indexes/constraints/FKs, so none of those need to be dropped explicitly first).
ALTER TABLE warehouses
  DROP COLUMN address_line_1,
  DROP COLUMN address_line_2,
  DROP COLUMN country_code,
  DROP COLUMN state_id,
  DROP COLUMN district,
  DROP COLUMN city,
  DROP COLUMN postal_code,
  DROP COLUMN contact_person,
  DROP COLUMN mobile_number,
  DROP COLUMN email,
  DROP COLUMN landline_number;
