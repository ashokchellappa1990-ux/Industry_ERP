-- Adds username/mobile-number identity and account_status to the existing global users table.
-- Added nullable first, backfilled, then constrained NOT NULL so this is safe to run against a
-- table that already has rows.

ALTER TABLE users ADD COLUMN username VARCHAR(50);
ALTER TABLE users ADD COLUMN mobile_number VARCHAR(20);

-- One-off backfill for pre-existing rows (today: only the dev seed admin user). Derives a
-- username from the email local-part and assigns a clearly-fake placeholder mobile number.
-- Not a general-purpose backfill strategy for a populated production table.
UPDATE users
SET username = SPLIT_PART(email, '@', 1),
    mobile_number = '+00000000000'
WHERE username IS NULL;

ALTER TABLE users ALTER COLUMN username SET NOT NULL;
ALTER TABLE users ALTER COLUMN mobile_number SET NOT NULL;

ALTER TABLE users ALTER COLUMN email DROP NOT NULL;

ALTER TABLE users
  ADD COLUMN username_normalized VARCHAR(50) GENERATED ALWAYS AS (LOWER(TRIM(username))) STORED;

ALTER TABLE users
  ADD COLUMN email_normalized VARCHAR(255) GENERATED ALWAYS AS (LOWER(TRIM(email))) STORED;

ALTER TABLE users
  ADD COLUMN account_status VARCHAR(20) NOT NULL DEFAULT 'pending_verification'
    CHECK (account_status IN ('pending_verification', 'active', 'inactive', 'suspended'));

UPDATE users
SET account_status = CASE WHEN is_active THEN 'active' ELSE 'inactive' END;

DROP INDEX IF EXISTS uq_users_email;

CREATE UNIQUE INDEX uq_users_username_normalized ON users (username_normalized);
CREATE UNIQUE INDEX uq_users_mobile_number ON users (mobile_number);
CREATE UNIQUE INDEX uq_users_email_normalized ON users (email_normalized);

COMMENT ON COLUMN users.username_normalized IS 'Generated, always lower(trim(username)) - cannot drift from username. Case-insensitive uniqueness target.';
COMMENT ON COLUMN users.email_normalized IS 'Generated, always lower(trim(email)) - cannot drift from email. Nullable like email; unique index allows multiple NULLs.';
COMMENT ON COLUMN users.account_status IS 'Authoritative account lifecycle status, superseding the legacy is_active boolean (dropped in 010_drop_users_is_active.sql).';
