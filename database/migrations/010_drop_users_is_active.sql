-- is_active was superseded by account_status (004_alter_users_add_identity_columns.sql
-- already backfilled account_status from it). Dropped here, in its own migration, so the
-- backfill and the removal are each independently reviewable/revertible.

ALTER TABLE users DROP COLUMN is_active;
