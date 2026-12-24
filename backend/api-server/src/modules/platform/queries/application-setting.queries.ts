export const ApplicationSettingQueries = {
  // Loaded once per request as a full key/value map (the table is small and rarely written) -
  // cheaper than one query per setting, and avoids N round trips for the app-config endpoint.
  findAllActive: `
    SELECT setting_key, setting_value, data_type
    FROM application_settings
    WHERE is_active = TRUE
  `,
} as const;
