import type { Country } from '../../models/country.model';

export interface CountryRepository {
  findAllActive(): Promise<Country[]>;
  findActiveByIso2(iso2: string): Promise<Country | null>;
}
