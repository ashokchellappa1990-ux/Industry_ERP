import type { DatabaseClient } from '../../../../core/database/connection/database-client.interface';
import { queryExecutor } from '../../../../core/database/query-executor/query-executor';
import { ApplicationSettingQueries } from '../../queries/application-setting.queries';
import type { ApplicationSettingRepository, ApplicationSettingRow } from '../interfaces/application-setting.repository';

interface ApplicationSettingDbRow {
  setting_key: string;
  setting_value: string;
  data_type: ApplicationSettingRow['dataType'];
}

export class PostgresApplicationSettingRepository implements ApplicationSettingRepository {
  constructor(private readonly db: DatabaseClient) {}

  async findAllActive(): Promise<ApplicationSettingRow[]> {
    const result = await this.db.query<ApplicationSettingDbRow>(ApplicationSettingQueries.findAllActive);
    return result.rows.map((row) => ({
      settingKey: row.setting_key,
      settingValue: row.setting_value,
      dataType: row.data_type,
    }));
  }
}

export const applicationSettingRepository: ApplicationSettingRepository = new PostgresApplicationSettingRepository(
  queryExecutor,
);
