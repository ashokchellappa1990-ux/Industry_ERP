-- Supports proper Indian GSTIN/PAN/TAN validation (structural + checksum + state-code +
-- holder-category rules) across every module that carries tax registrations: Organization,
-- Branch, Supplier and Customer. Adds two new master types rather than hardcoding either list in
-- application code:
--
--   GST_STATE_CODE  - the two-digit GST jurisdiction codes a GSTIN's first two characters must be
--                      one of. Deprecated/merged codes (25, 28) are intentionally omitted - 25
--                      (Daman and Diu) and 26 (Dadra and Nagar Haveli) merged into one UT in 2020
--                      (now carried under 26), and 28 (undivided Andhra Pradesh) was retired when
--                      Telangana (36) was carved out in 2014, replaced by new AP code 37.
--   ENTITY_NATURE   - the legal constitution of an organization/branch/supplier/customer (e.g.
--                      Individual, Company, Trust). Each row's metadata.panHolderCode is the PAN
--                      holder-category letter (4th character of a PAN) it corresponds to, so a
--                      mismatch between a party's declared Nature and their PAN's own category
--                      letter can be flagged as a (non-blocking) warning.

INSERT INTO common_masters (master_type, master_code, master_name, country_code, display_order) VALUES
    ('GST_STATE_CODE', '01', 'Jammu and Kashmir', 'IN', 1),
    ('GST_STATE_CODE', '02', 'Himachal Pradesh', 'IN', 2),
    ('GST_STATE_CODE', '03', 'Punjab', 'IN', 3),
    ('GST_STATE_CODE', '04', 'Chandigarh', 'IN', 4),
    ('GST_STATE_CODE', '05', 'Uttarakhand', 'IN', 5),
    ('GST_STATE_CODE', '06', 'Haryana', 'IN', 6),
    ('GST_STATE_CODE', '07', 'Delhi', 'IN', 7),
    ('GST_STATE_CODE', '08', 'Rajasthan', 'IN', 8),
    ('GST_STATE_CODE', '09', 'Uttar Pradesh', 'IN', 9),
    ('GST_STATE_CODE', '10', 'Bihar', 'IN', 10),
    ('GST_STATE_CODE', '11', 'Sikkim', 'IN', 11),
    ('GST_STATE_CODE', '12', 'Arunachal Pradesh', 'IN', 12),
    ('GST_STATE_CODE', '13', 'Nagaland', 'IN', 13),
    ('GST_STATE_CODE', '14', 'Manipur', 'IN', 14),
    ('GST_STATE_CODE', '15', 'Mizoram', 'IN', 15),
    ('GST_STATE_CODE', '16', 'Tripura', 'IN', 16),
    ('GST_STATE_CODE', '17', 'Meghalaya', 'IN', 17),
    ('GST_STATE_CODE', '18', 'Assam', 'IN', 18),
    ('GST_STATE_CODE', '19', 'West Bengal', 'IN', 19),
    ('GST_STATE_CODE', '20', 'Jharkhand', 'IN', 20),
    ('GST_STATE_CODE', '21', 'Odisha', 'IN', 21),
    ('GST_STATE_CODE', '22', 'Chhattisgarh', 'IN', 22),
    ('GST_STATE_CODE', '23', 'Madhya Pradesh', 'IN', 23),
    ('GST_STATE_CODE', '24', 'Gujarat', 'IN', 24),
    ('GST_STATE_CODE', '26', 'Dadra and Nagar Haveli and Daman and Diu', 'IN', 26),
    ('GST_STATE_CODE', '27', 'Maharashtra', 'IN', 27),
    ('GST_STATE_CODE', '29', 'Karnataka', 'IN', 29),
    ('GST_STATE_CODE', '30', 'Goa', 'IN', 30),
    ('GST_STATE_CODE', '31', 'Lakshadweep', 'IN', 31),
    ('GST_STATE_CODE', '32', 'Kerala', 'IN', 32),
    ('GST_STATE_CODE', '33', 'Tamil Nadu', 'IN', 33),
    ('GST_STATE_CODE', '34', 'Puducherry', 'IN', 34),
    ('GST_STATE_CODE', '35', 'Andaman and Nicobar Islands', 'IN', 35),
    ('GST_STATE_CODE', '36', 'Telangana', 'IN', 36),
    ('GST_STATE_CODE', '37', 'Andhra Pradesh', 'IN', 37),
    ('GST_STATE_CODE', '38', 'Ladakh', 'IN', 38),
    ('GST_STATE_CODE', '97', 'Other Territory', 'IN', 97)
ON CONFLICT (master_type, master_code) DO NOTHING;

INSERT INTO common_masters (master_type, master_code, master_name, description, display_order, metadata) VALUES
    ('ENTITY_NATURE', 'INDIVIDUAL', 'Individual', 'A natural person trading in their own name', 1, '{"panHolderCode":"P"}'),
    ('ENTITY_NATURE', 'HUF', 'Hindu Undivided Family (HUF)', NULL, 2, '{"panHolderCode":"H"}'),
    ('ENTITY_NATURE', 'FIRM', 'Partnership Firm', 'Includes Limited Liability Partnerships', 3, '{"panHolderCode":"F"}'),
    ('ENTITY_NATURE', 'COMPANY', 'Company', NULL, 4, '{"panHolderCode":"C"}'),
    ('ENTITY_NATURE', 'AOP', 'Association of Persons (AOP)', NULL, 5, '{"panHolderCode":"A"}'),
    ('ENTITY_NATURE', 'BOI', 'Body of Individuals (BOI)', NULL, 6, '{"panHolderCode":"B"}'),
    ('ENTITY_NATURE', 'GOVERNMENT', 'Government', NULL, 7, '{"panHolderCode":"G"}'),
    ('ENTITY_NATURE', 'LOCAL_AUTHORITY', 'Local Authority', NULL, 8, '{"panHolderCode":"L"}'),
    ('ENTITY_NATURE', 'TRUST', 'Trust (AOP)', NULL, 9, '{"panHolderCode":"T"}'),
    ('ENTITY_NATURE', 'ARTIFICIAL_JURIDICAL_PERSON', 'Artificial Juridical Person', NULL, 10, '{"panHolderCode":"J"}')
ON CONFLICT (master_type, master_code) DO NOTHING;

ALTER TABLE organizations ADD COLUMN entity_nature_id BIGINT REFERENCES common_masters(id) ON DELETE RESTRICT;
ALTER TABLE branches ADD COLUMN entity_nature_id BIGINT REFERENCES common_masters(id) ON DELETE RESTRICT;
ALTER TABLE suppliers ADD COLUMN entity_nature_id BIGINT REFERENCES common_masters(id) ON DELETE RESTRICT;
ALTER TABLE customers ADD COLUMN entity_nature_id BIGINT REFERENCES common_masters(id) ON DELETE RESTRICT;

CREATE INDEX idx_organizations_entity_nature_id ON organizations(entity_nature_id);
CREATE INDEX idx_branches_entity_nature_id ON branches(entity_nature_id);
CREATE INDEX idx_suppliers_entity_nature_id ON suppliers(entity_nature_id);
CREATE INDEX idx_customers_entity_nature_id ON customers(entity_nature_id);
