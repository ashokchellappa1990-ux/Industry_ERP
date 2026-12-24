-- Adds country-level defaults used to suggest currency/time zone during organization setup, so
-- that COUNTRY data does not need to be duplicated into common_masters (see
-- 013_create_common_masters_table.sql for the reasoning).

ALTER TABLE countries ADD COLUMN default_currency_code VARCHAR(3);
ALTER TABLE countries ADD COLUMN default_timezone VARCHAR(50);

COMMENT ON COLUMN countries.default_currency_code IS 'ISO 4217 code suggested as the default organization currency for this country; nullable - not every country has one configured yet.';
COMMENT ON COLUMN countries.default_timezone IS 'IANA time zone identifier suggested as the default for this country; nullable for the same reason.';

UPDATE countries SET default_currency_code = 'INR', default_timezone = 'Asia/Kolkata' WHERE iso2 = 'IN';
UPDATE countries SET default_currency_code = 'AED', default_timezone = 'Asia/Dubai' WHERE iso2 = 'AE';
UPDATE countries SET default_currency_code = 'GBP', default_timezone = 'Europe/London' WHERE iso2 = 'GB';
UPDATE countries SET default_currency_code = 'USD', default_timezone = 'America/New_York' WHERE iso2 = 'US';
