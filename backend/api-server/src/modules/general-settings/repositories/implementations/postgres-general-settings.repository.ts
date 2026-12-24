import type { DatabaseClient } from '../../../../core/database/connection/database-client.interface';
import { queryExecutor } from '../../../../core/database/query-executor/query-executor';
import type { OrganizationStatus } from '../../../organization/models/organization.model';
import type { GeneralSettings } from '../../models/general-settings.model';
import { GeneralSettingsQueries } from '../../queries/general-settings.queries';
import type { UpdateGeneralSettingsInput } from '../../types/general-settings.types';
import type { AccessibleOrganization, GeneralSettingsRepository } from '../interfaces/general-settings.repository';

interface GeneralSettingsRow {
  id: string;
  organization_id: string;
  default_currency_master_id: string;
  currency_code: string;
  currency_name: string;
  currency_metadata: Record<string, unknown> | null;
  number_format_id: string;
  number_format_code: string;
  number_format_sample: string;
  qty_decimal_places: number;
  value_decimal_places: number;
  created_at: Date;
  updated_at: Date;
}

function mapRow(row: GeneralSettingsRow): GeneralSettings {
  const symbol = row.currency_metadata?.['symbol'];
  return {
    id: row.id,
    organizationId: row.organization_id,
    defaultCurrencyMasterId: row.default_currency_master_id,
    currencyCode: row.currency_code,
    currencyName: row.currency_name,
    currencySymbol: typeof symbol === 'string' ? symbol : null,
    numberFormatId: row.number_format_id,
    numberFormatCode: row.number_format_code,
    numberFormatSample: row.number_format_sample,
    qtyDecimalPlaces: row.qty_decimal_places,
    valueDecimalPlaces: row.value_decimal_places,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export class PostgresGeneralSettingsRepository implements GeneralSettingsRepository {
  constructor(private readonly db: DatabaseClient) {}

  async findAccessibleOrganizationForUser(organizationId: string, userId: string): Promise<AccessibleOrganization | null> {
    const result = await this.db.query<{
      id: string;
      organization_code: string;
      organization_name: string;
      organization_status: OrganizationStatus;
      tenant_id: string;
    }>(GeneralSettingsQueries.findAccessibleOrganizationForUser, [organizationId, userId]);
    const row = result.rows[0];
    if (!row) return null;
    return {
      id: row.id,
      organizationCode: row.organization_code,
      organizationName: row.organization_name,
      organizationStatus: row.organization_status,
      tenantId: row.tenant_id,
    };
  }

  async getOrCreate(organizationId: string, userId: string): Promise<GeneralSettings> {
    await this.db.query(GeneralSettingsQueries.ensureDefaultRow, [organizationId, userId]);
    const result = await this.db.query<GeneralSettingsRow>(GeneralSettingsQueries.findByOrganizationId, [organizationId]);
    const row = result.rows[0];
    if (!row) {
      throw new Error('General settings could not be created or re-read immediately afterwards');
    }
    return mapRow(row);
  }

  async update(input: UpdateGeneralSettingsInput, userId: string): Promise<GeneralSettings> {
    await this.db.query(GeneralSettingsQueries.updateSettings, [
      input.organizationId,
      input.defaultCurrencyMasterId,
      input.numberFormatId,
      input.qtyDecimalPlaces,
      input.valueDecimalPlaces,
      userId,
    ]);
    const result = await this.db.query<GeneralSettingsRow>(GeneralSettingsQueries.findByOrganizationId, [input.organizationId]);
    const row = result.rows[0];
    if (!row) {
      throw new Error('General settings were updated but could not be re-read immediately afterwards');
    }
    return mapRow(row);
  }
}

export const generalSettingsRepository: GeneralSettingsRepository = new PostgresGeneralSettingsRepository(queryExecutor);
