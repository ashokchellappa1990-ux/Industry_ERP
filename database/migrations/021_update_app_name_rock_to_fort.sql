-- Rename the product identity to "Rock-To-Fort ERP" per updated stakeholder direction.
-- Migration 020 is already applied in existing environments, so this value change
-- is a new forward migration rather than an edit to that file.
UPDATE application_settings
SET setting_value = 'Rock-To-Fort ERP'
WHERE setting_key = 'APP_NAME';

UPDATE application_settings
SET setting_value = 'Rock-To-Fort'
WHERE setting_key = 'APP_SHORT_NAME';
