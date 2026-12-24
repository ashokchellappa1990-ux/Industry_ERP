-- Bug fix: migration 039 pointed tax_registrations' tenant-sync trigger at the shared
-- sync_owner_tenant_id() function, which also serves addresses/contacts and therefore checks
-- NEW.warehouse_id - a column that only exists on addresses/contacts (warehouses have no tax
-- registration concept, per migration 037). For a customer-owned tax_registrations row
-- (customer_id set, organization_id/branch_id/supplier_id all NULL), PL/pgSQL's ELSIF chain
-- reaches the warehouse_id check before the customer_id one and raises
-- "record ""new"" has no field ""warehouse_id""", since that branch dereferences a column this
-- table does not have. Give tax_registrations its own trigger function with only the four owner
-- columns it actually has, instead of sharing one designed for a different table shape.

CREATE FUNCTION sync_tax_registration_tenant_id()
RETURNS TRIGGER AS $$
BEGIN
  IF NEW.organization_id IS NOT NULL THEN
    SELECT tenant_id INTO NEW.tenant_id FROM organizations WHERE id = NEW.organization_id;
  ELSIF NEW.branch_id IS NOT NULL THEN
    SELECT tenant_id INTO NEW.tenant_id FROM branches WHERE id = NEW.branch_id;
  ELSIF NEW.supplier_id IS NOT NULL THEN
    SELECT tenant_id INTO NEW.tenant_id FROM suppliers WHERE id = NEW.supplier_id;
  ELSIF NEW.customer_id IS NOT NULL THEN
    SELECT tenant_id INTO NEW.tenant_id FROM customers WHERE id = NEW.customer_id;
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER trg_tax_registrations_sync_tenant ON tax_registrations;
CREATE TRIGGER trg_tax_registrations_sync_tenant
  BEFORE INSERT OR UPDATE OF organization_id, branch_id, supplier_id, customer_id ON tax_registrations
  FOR EACH ROW EXECUTE FUNCTION sync_tax_registration_tenant_id();
