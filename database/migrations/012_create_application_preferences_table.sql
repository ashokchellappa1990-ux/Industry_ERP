-- Generic key/value store for platform-wide display settings (e.g. the application name shown
-- on the login, registration and dashboard headers), so they can be changed later without a code
-- deployment. Seeded directly here for the same reason as 011_create_countries_table.sql: this is
-- fixed platform configuration, not environment-specific dev/test data.

CREATE TABLE application_preferences (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    preference_key VARCHAR(100) NOT NULL,
    preference_value TEXT NOT NULL,
    description VARCHAR(255),
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

ALTER TABLE application_preferences ADD CONSTRAINT uq_application_preferences_key UNIQUE (preference_key);

COMMENT ON TABLE application_preferences IS 'Platform-wide key/value display settings, such as the application name shown in page headers. Not tenant-scoped.';

INSERT INTO application_preferences (preference_key, preference_value, description) VALUES
    ('application_name', 'Rock-To-Fort ERP Solutions', 'Display name shown on the login, registration and dashboard headers.')
ON CONFLICT (preference_key) DO NOTHING;
