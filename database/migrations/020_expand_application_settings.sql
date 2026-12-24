-- Broadens the generic application_preferences key/value store into a general-purpose
-- application_settings table: branding, developer/copyright attribution and theme colour
-- configuration, grouped by setting_group, so none of it needs a frontend code deployment to
-- change. Renamed (not duplicated) per the "reuse an existing table" instruction - this is the
-- same table, broadened to match the scope it has grown into.

ALTER TABLE application_preferences RENAME TO application_settings;
ALTER TABLE application_settings RENAME COLUMN preference_key TO setting_key;
ALTER TABLE application_settings RENAME COLUMN preference_value TO setting_value;
ALTER TABLE application_settings RENAME CONSTRAINT uq_application_preferences_key TO uq_application_settings_key;

ALTER TABLE application_settings
    ADD COLUMN setting_group VARCHAR(50) NOT NULL DEFAULT 'APPLICATION',
    ADD COLUMN data_type VARCHAR(20) NOT NULL DEFAULT 'STRING'
        CONSTRAINT ck_application_settings_data_type CHECK (data_type IN ('STRING', 'NUMBER', 'BOOLEAN', 'JSON')),
    ADD COLUMN is_active BOOLEAN NOT NULL DEFAULT TRUE;

CREATE INDEX idx_application_settings_group_active ON application_settings (setting_group, is_active);

COMMENT ON TABLE application_settings IS 'Platform-wide key/value configuration (application identity, developer/copyright attribution, theme colours), grouped by setting_group. Not tenant-scoped. Read-only from the application''s own APIs - there is no endpoint to modify these at runtime.';

-- The pre-existing row carried the old product identity under the old key naming; migrate it to
-- the new identity and key convention rather than leaving a stray legacy row alongside the new set.
UPDATE application_settings
SET setting_key = 'APP_NAME', setting_value = 'Rock Fort ERP', setting_group = 'APPLICATION',
    description = 'Application display name shown throughout the UI and browser title.'
WHERE setting_key = 'application_name';

INSERT INTO application_settings (setting_group, setting_key, setting_value, data_type, description) VALUES
    ('APPLICATION', 'APP_SHORT_NAME', 'Rock Fort', 'STRING', 'Compact application name for tight layout spaces.'),
    ('APPLICATION', 'APP_DESCRIPTION', 'Crusher and Quarry Management ERP', 'STRING', 'Short application description.'),
    ('APPLICATION', 'APP_TAGLINE', 'Crusher & Quarry Management', 'STRING', 'Application tagline shown on the login screen.'),

    ('BRANDING', 'DEVELOPER_NAME', 'ScopeToSolution Technologies Pvt. Ltd.', 'STRING', 'Developer attribution, never the product name.'),
    ('BRANDING', 'COPYRIGHT_OWNER', 'ScopeToSolution Technologies Pvt. Ltd.', 'STRING', 'Copyright owner shown in footer attribution.'),
    ('BRANDING', 'COPYRIGHT_YEAR_MODE', 'DYNAMIC', 'STRING', 'DYNAMIC computes the current year; any other value is used as a literal copyright year.'),
    ('BRANDING', 'SHOW_DEVELOPER_ATTRIBUTION', 'true', 'BOOLEAN', 'Whether to show developer attribution in footers.'),
    ('BRANDING', 'SHOW_COMPANY_LOGO', 'false', 'BOOLEAN', 'Must remain false - the developer company logo is never displayed as the product identity.'),

    ('THEME', 'THEME_PRIMARY', '#01387E', 'STRING', 'Primary buttons, active navigation, important controls.'),
    ('THEME', 'THEME_PRIMARY_DARK', '#022F6C', 'STRING', 'Hover states and dark blue surfaces.'),
    ('THEME', 'THEME_SECONDARY', '#119CB3', 'STRING', 'Secondary actions, links, indicators.'),
    ('THEME', 'THEME_ACCENT', '#FD530F', 'STRING', 'Important actions and selective highlights.'),
    ('THEME', 'THEME_NAVIGATION', '#0B1F3A', 'STRING', 'Sidebar and navigation background.'),
    ('THEME', 'THEME_LIGHT_TEAL', '#DDF3F6', 'STRING', 'Information highlights and selected states.'),
    ('THEME', 'THEME_LIGHT_ORANGE', '#FFF0E9', 'STRING', 'Secondary highlights.'),
    ('THEME', 'THEME_PAGE_BACKGROUND', '#F5F7FA', 'STRING', 'Main application background.'),
    ('THEME', 'THEME_CARD_BACKGROUND', '#FFFFFF', 'STRING', 'Cards, forms and content panels.'),
    ('THEME', 'THEME_TEXT_PRIMARY', '#1F2937', 'STRING', 'Main text colour.'),
    ('THEME', 'THEME_TEXT_SECONDARY', '#64748B', 'STRING', 'Supporting text colour.'),
    ('THEME', 'THEME_BORDER', '#E2E8F0', 'STRING', 'Borders and separators.'),
    ('THEME', 'THEME_SUCCESS', '#16A34A', 'STRING', 'Success status colour.'),
    ('THEME', 'THEME_WARNING', '#D97706', 'STRING', 'Warning status colour.'),
    ('THEME', 'THEME_ERROR', '#DC2626', 'STRING', 'Error status colour.'),
    ('THEME', 'THEME_INFO', '#119CB3', 'STRING', 'Informational status colour.')
ON CONFLICT (setting_key) DO NOTHING;
