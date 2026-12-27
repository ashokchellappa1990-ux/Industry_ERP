-- A gate-entry-sourced GRN's warehouse is derived from the weighment's storage location, which is
-- branch-scoped and only optionally linked to a warehouse (storage_locations.warehouse_id is
-- nullable by design - see migration 034). Forcing grns.warehouse_id to always be set contradicted
-- that design, so it is relaxed here; the service layer still requires it for manually-entered
-- (non gate-entry) GRNs, where there is no storage location to derive it from.
ALTER TABLE grns ALTER COLUMN warehouse_id DROP NOT NULL;
