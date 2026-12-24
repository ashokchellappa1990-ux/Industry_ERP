-- The wordmark on the login page's dark panel is now rendered on its own light backdrop plate
-- for contrast, so the true brand colours (WORDMARK_COLOR_PRIMARY/_SECONDARY/_ACCENT) are used
-- everywhere; the dark-background tint added in migration 022 is no longer referenced anywhere.
DELETE FROM application_settings
WHERE setting_key = 'WORDMARK_COLOR_PRIMARY_ON_DARK';
