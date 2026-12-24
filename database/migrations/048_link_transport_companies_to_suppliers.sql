-- Transport Company is also a Supplier: every transport company now auto-creates/maintains a
-- linked suppliers row (supplier_type_id resolved dynamically to the already-seeded 'TRANSPORT'
-- SUPPLIER_TYPE common_master code - see migration 035), and reuses the Supplier module's own
-- shared addresses/contacts/tax_registrations tables for multi-address, multi-contact and GSTIN
-- capture instead of adding new child tables or owner columns here.
--
-- Safe to add supplier_id as NOT NULL in one step: transport_companies has 0 rows in every
-- environment this has shipped to (confirmed live before writing this migration), so there is
-- nothing to backfill.

ALTER TABLE transport_companies
  ADD COLUMN supplier_id BIGINT;

ALTER TABLE transport_companies
  ADD CONSTRAINT fk_transport_companies_supplier FOREIGN KEY (supplier_id) REFERENCES suppliers (id) ON DELETE RESTRICT;

ALTER TABLE transport_companies
  ALTER COLUMN supplier_id SET NOT NULL;

ALTER TABLE transport_companies
  ADD CONSTRAINT uq_transport_companies_supplier UNIQUE (supplier_id);

CREATE INDEX idx_transport_companies_supplier_id ON transport_companies (supplier_id);

ALTER TABLE transport_companies
  DROP COLUMN contact_person,
  DROP COLUMN phone,
  DROP COLUMN gstin,
  DROP COLUMN address;

COMMENT ON TABLE transport_companies IS 'Logistics vendor / hired transporter master, referenced from Vehicle Master and future Load Dispatch/Gate Entry/Weighment screens. branch_id is nullable: NULL means available to the whole organization, same "Associated With" pattern as every other module. Every transport company is also a supplier: supplier_id links to a linked suppliers row (supplier_type_id = TRANSPORT) that owns the actual address/contact/GSTIN data via the shared addresses/contacts/tax_registrations tables.';
COMMENT ON COLUMN transport_companies.supplier_id IS 'FK to the auto-created/maintained linked supplier row (supplier_type_id resolved to the TRANSPORT common_master code). Addresses, contacts and GSTIN (a tax_registrations row) are captured and stored against this supplier, not on transport_companies itself.';
