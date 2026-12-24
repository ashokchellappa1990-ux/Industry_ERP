import type { DatabaseClient } from '../../../../core/database/connection/database-client.interface';
import { queryExecutor } from '../../../../core/database/query-executor/query-executor';
import type { OrganizationStatus } from '../../../organization/models/organization.model';
import type { RefNumberSetting, ResetFrequency, YearMonthFormat } from '../../models/ref-number-setting.model';
import { RefNumberSettingQueries } from '../../queries/ref-number-setting.queries';
import type { UpdateRefNumberSettingInput } from '../../types/ref-number-setting.types';
import type {
  AccessibleOrganization,
  GeneratedReferenceNumber,
  RefNumberSettingRepository,
  ResetPeriodTokens,
} from '../interfaces/ref-number-setting.repository';

interface RefNumberSettingRow {
  id: string;
  organization_id: string;
  transaction_code: string;
  transaction_name: string;
  prefix: string;
  separator: string;
  year_month_format: YearMonthFormat;
  reset_frequency: ResetFrequency;
  number_width: number;
  current_reset_period: string | null;
  next_number: number;
  is_active: boolean;
  created_at: Date;
  updated_at: Date;
}

function mapRow(row: RefNumberSettingRow): RefNumberSetting {
  return {
    id: row.id,
    organizationId: row.organization_id,
    transactionCode: row.transaction_code,
    transactionName: row.transaction_name,
    prefix: row.prefix,
    separator: row.separator,
    yearMonthFormat: row.year_month_format,
    resetFrequency: row.reset_frequency,
    numberWidth: row.number_width,
    currentResetPeriod: row.current_reset_period,
    nextNumber: row.next_number,
    isActive: row.is_active,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export class PostgresRefNumberSettingRepository implements RefNumberSettingRepository {
  async findAccessibleOrganizationForUser(organizationId: string, userId: string): Promise<AccessibleOrganization | null> {
    const result = await queryExecutor.query<{
      id: string;
      organization_code: string;
      organization_name: string;
      organization_status: OrganizationStatus;
      tenant_id: string;
    }>(RefNumberSettingQueries.findAccessibleOrganizationForUser, [organizationId, userId]);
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

  async listByOrganization(organizationId: string): Promise<RefNumberSetting[]> {
    const result = await queryExecutor.query<RefNumberSettingRow>(RefNumberSettingQueries.listByOrganization, [organizationId]);
    return result.rows.map(mapRow);
  }

  async findByIdForOrganization(id: string, organizationId: string): Promise<RefNumberSetting | null> {
    const result = await queryExecutor.query<RefNumberSettingRow>(RefNumberSettingQueries.findByIdForOrganization, [id, organizationId]);
    return result.rows[0] ? mapRow(result.rows[0]) : null;
  }

  async update(input: UpdateRefNumberSettingInput & { id: string }, userId: string): Promise<RefNumberSetting> {
    await queryExecutor.query(RefNumberSettingQueries.updateSettings, [
      input.id,
      input.organizationId,
      input.prefix,
      input.separator,
      input.yearMonthFormat,
      input.resetFrequency,
      input.numberWidth,
      input.isActive,
      userId,
    ]);
    const updated = await this.findByIdForOrganization(input.id, input.organizationId);
    if (!updated) {
      throw new Error('Reference number setting was updated but could not be re-read immediately afterwards');
    }
    return updated;
  }

  async ensureDefaultRow(organizationId: string, transactionCode: string, transactionName: string, defaultPrefix: string, userId: string): Promise<void> {
    await queryExecutor.query(RefNumberSettingQueries.ensureDefaultRow, [organizationId, transactionCode, transactionName, defaultPrefix, userId]);
  }

  async incrementAndGet(
    db: DatabaseClient,
    organizationId: string,
    transactionCode: string,
    transactionName: string,
    defaultPrefix: string,
    userId: string,
    periods: ResetPeriodTokens,
  ): Promise<GeneratedReferenceNumber> {
    await db.query(RefNumberSettingQueries.ensureDefaultRow, [organizationId, transactionCode, transactionName, defaultPrefix, userId]);

    const result = await db.query<{
      next_number: number;
      prefix: string;
      separator: string;
      number_width: number;
      year_month_format: YearMonthFormat;
    }>(RefNumberSettingQueries.incrementAndGet, [organizationId, transactionCode, periods.monthly, periods.calendarYear, periods.financialYear]);

    const row = result.rows[0];
    if (!row) {
      throw new Error('Reference number could not be generated');
    }
    return {
      nextNumber: row.next_number,
      prefix: row.prefix,
      separator: row.separator,
      numberWidth: row.number_width,
      yearMonthFormat: row.year_month_format,
    };
  }
}

export const refNumberSettingRepository: RefNumberSettingRepository = new PostgresRefNumberSettingRepository();
