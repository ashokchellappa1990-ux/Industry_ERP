-- Dedicated theme settings for the authenticated application's sidebar, distinct from
-- THEME_NAVIGATION (which stays the dark navy used by the login brand panel) - the app shell
-- sidebar now uses its own blue/orange/teal so changing one never silently changes the other.
INSERT INTO application_settings (setting_group, setting_key, setting_value, data_type, description) VALUES
    ('THEME', 'THEME_SIDEBAR_BACKGROUND', '#0752A0', 'STRING', 'Application sidebar background colour.'),
    ('THEME', 'THEME_SIDEBAR_HOVER_BACKGROUND', '#F45116', 'STRING', 'Sidebar navigation link background colour on hover.'),
    ('THEME', 'THEME_SIDEBAR_HOVER_TEXT', '#119CB3', 'STRING', 'Sidebar navigation link text colour on hover.')
ON CONFLICT (setting_key) DO NOTHING;
