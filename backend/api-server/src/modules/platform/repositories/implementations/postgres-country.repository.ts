import type { DatabaseClient } from '../../../../core/database/connection/database-client.interface';
import { queryExecutor } from '../../../../core/database/query-executor/query-executor';
import type { Country } from '../../models/country.model';
import { CountryQueries } from '../../queries/country.queries';
import type { CountryRepository } from '../interfaces/country.repository';

interface CountryRow {
  id: string;
  iso2: string;
  name: string;
  dial_code: string;
  default_currency_code: string | null;
  default_timezone: string | null;
}

function mapRowToCountry(row: CountryRow): Country {
  return {
    id: row.id,
    iso2: row.iso2,
    name: row.name,
    dialCode: row.dial_code,
    defaultCurrencyCode: row.default_currency_code,
    defaultTimezone: row.default_timezone,
  };
}

export class PostgresCountryRepository implements CountryRepository {
  constructor(private readonly db: DatabaseClient) {}

  async findAllActive(): Promise<Country[]> {
    const result = await this.db.query<CountryRow>(CountryQueries.findAllActive);
    return result.rows.map(mapRowToCountry);
  }

  async findActiveByIso2(iso2: string): Promise<Country | null> {
    const result = await this.db.query<CountryRow>(CountryQueries.findActiveByIso2, [iso2]);
    return result.rows[0] ? mapRowToCountry(result.rows[0]) : null;
  }
}

export const countryRepository: CountryRepository = new PostgresCountryRepository(queryExecutor);
