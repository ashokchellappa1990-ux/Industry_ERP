-- Updates the login page's hero copy (tagline heading + supporting description) to match the
-- approved login redesign. These settings are consumed by the frontend's PlatformService /
-- ThemeService pipeline, not hardcoded in the login component.
UPDATE application_settings SET setting_value = 'Integrated ERP for Crusher & Quarry Business' WHERE setting_key = 'APP_TAGLINE';
UPDATE application_settings SET setting_value = 'Streamline operations, inventory, dispatch, fleet, accounts and compliances - all in one platform.' WHERE setting_key = 'APP_DESCRIPTION';
