-- Rename the product identity to the fused "RockToFort" wordmark form (mirroring the
-- "ScopeToSolution" naming pattern) and add the segmented-colour wordmark configuration
-- used to render it consistently on the login screen and application header.
UPDATE application_settings
SET setting_value = 'RockToFort ERP'
WHERE setting_key = 'APP_NAME';

UPDATE application_settings
SET setting_value = 'RockToFort'
WHERE setting_key = 'APP_SHORT_NAME';

INSERT INTO application_settings (setting_group, setting_key, setting_value, data_type, description) VALUES
    ('BRANDING', 'APP_NAME_WORDMARK', '[{"text":"Rock","role":"primary"},{"text":"To","role":"secondary"},{"text":"Fort","role":"accent"},{"text":" ERP","role":"primary"}]', 'JSON', 'Ordered text/role segments composing the coloured application-name wordmark. Roles resolve against the WORDMARK_COLOR_* settings, never literal hex, so the colour palette stays centrally managed.'),
    ('BRANDING', 'WORDMARK_COLOR_PRIMARY', '#0752A0', 'STRING', 'Wordmark "primary" role colour, used on light backgrounds (application header, register, coming-soon).'),
    ('BRANDING', 'WORDMARK_COLOR_PRIMARY_ON_DARK', '#5B9BD9', 'STRING', 'Wordmark "primary" role colour used only on dark backgrounds (login brand panel) - a lightened tint of WORDMARK_COLOR_PRIMARY, which otherwise fails WCAG contrast against the dark navy panel.'),
    ('BRANDING', 'WORDMARK_COLOR_SECONDARY', '#119CB3', 'STRING', 'Wordmark "secondary" role colour.'),
    ('BRANDING', 'WORDMARK_COLOR_ACCENT', '#F45116', 'STRING', 'Wordmark "accent" role colour.')
ON CONFLICT (setting_key) DO NOTHING;
