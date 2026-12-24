-- White reads far better than teal against the sidebar's orange hover background - teal and
-- orange sit at ~1.1:1 contrast against each other (nearly invisible) despite their very
-- different hues, because the two colours have almost the same luminance.
UPDATE application_settings
SET setting_value = '#FFFFFF'
WHERE setting_key = 'THEME_SIDEBAR_HOVER_TEXT';
