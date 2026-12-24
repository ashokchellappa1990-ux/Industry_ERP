CREATE TABLE user_credentials (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL,
    password_hash TEXT NOT NULL,
    password_changed_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

ALTER TABLE user_credentials
  ADD CONSTRAINT fk_user_credentials_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE;

-- One active credential record per user: a unique constraint on user_id, not just an index,
-- so it also backs the composite/foreign-key usage pattern and is self-documenting as 1:1.
ALTER TABLE user_credentials
  ADD CONSTRAINT uq_user_credentials_user_id UNIQUE (user_id);

INSERT INTO user_credentials (user_id, password_hash, password_changed_at)
SELECT id, password_hash, updated_at FROM users;

ALTER TABLE users DROP COLUMN password_hash;

COMMENT ON TABLE user_credentials IS 'Authentication credentials, separated from user profile data. Argon2id hashes only, never plaintext.';
