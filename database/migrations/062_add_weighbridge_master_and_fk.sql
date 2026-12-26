-- A Weighbridge Master is now in scope (user-requested, supersedes migration 060's deferral of
-- it): First/Second Weighment's weighbridge field moves from free text to a common_masters-backed
-- FK, following the same WEIGHBRIDGE master_type pattern as VEHICLE_TYPE/BODY_TYPE/FUEL_TYPE
-- (migration 047). Seeded with a single "Weighbridge-1" row; more can be added later as ordinary
-- common_masters rows, no further schema change required.

INSERT INTO common_masters (master_type, master_code, master_name, description, display_order)
VALUES ('WEIGHBRIDGE', 'WEIGHBRIDGE_1', 'Weighbridge-1', 'Primary weighbridge', 1)
ON CONFLICT (master_type, master_code) DO NOTHING;

ALTER TABLE first_weighments DROP COLUMN weighbridge;
ALTER TABLE first_weighments ADD COLUMN weighbridge_id BIGINT;
ALTER TABLE first_weighments
  ADD CONSTRAINT fk_first_weighments_weighbridge FOREIGN KEY (weighbridge_id) REFERENCES common_masters (id) ON DELETE RESTRICT;
CREATE INDEX idx_first_weighments_weighbridge_id ON first_weighments (weighbridge_id);

COMMENT ON COLUMN first_weighments.weighbridge_id IS 'FK to the WEIGHBRIDGE common_masters row used for this reading (optional).';

ALTER TABLE second_weighments ADD COLUMN weighbridge_id BIGINT;
ALTER TABLE second_weighments
  ADD CONSTRAINT fk_second_weighments_weighbridge FOREIGN KEY (weighbridge_id) REFERENCES common_masters (id) ON DELETE RESTRICT;
CREATE INDEX idx_second_weighments_weighbridge_id ON second_weighments (weighbridge_id);

COMMENT ON COLUMN second_weighments.weighbridge_id IS 'FK to the WEIGHBRIDGE common_masters row used for this reading (optional).';

-- Inventory Movement Area also moves from free text to a real Storage Location FK (that module
-- now exists and is the natural home for this - AGENTS.md rule #8 no longer blocks it).
ALTER TABLE first_weighments DROP COLUMN inventory_movement_area;
ALTER TABLE first_weighments ADD COLUMN inventory_movement_storage_location_id BIGINT;
ALTER TABLE first_weighments
  ADD CONSTRAINT fk_first_weighments_inventory_movement_storage_location
    FOREIGN KEY (inventory_movement_storage_location_id) REFERENCES storage_locations (id) ON DELETE RESTRICT;
CREATE INDEX idx_first_weighments_inventory_movement_storage_location_id ON first_weighments (inventory_movement_storage_location_id);

COMMENT ON COLUMN first_weighments.inventory_movement_storage_location_id IS 'FK to the Storage Location this material is being moved to/from (optional).';
