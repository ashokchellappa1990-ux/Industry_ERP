export const CountryQueries = {
  findAllActive: `
    SELECT id, iso2, name, dial_code, default_currency_code, default_timezone
    FROM countries
    WHERE is_active = TRUE
    ORDER BY name ASC
  `,
  findActiveByIso2: `
    SELECT id, iso2, name, dial_code, default_currency_code, default_timezone
    FROM countries
    WHERE iso2 = $1
      AND is_active = TRUE
  `,
} as const;
