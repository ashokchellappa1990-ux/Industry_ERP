import type { DatabaseClient } from '../../../../core/database/connection/database-client.interface';
import { queryExecutor } from '../../../../core/database/query-executor/query-executor';
import type { CommonMaster } from '../../models/common-master.model';
import { CommonMasterQueries } from '../../queries/common-master.queries';
import type { CommonMasterRepository } from '../interfaces/common-master.repository';

interface CommonMasterRow {
  id: string;
  master_type: string;
  master_code: string;
  master_name: string;
  description: string | null;
  parent_id: string | null;
  country_code: string | null;
  display_order: number;
  is_default: boolean;
  metadata: Record<string, unknown> | null;
}

function mapRowToCommonMaster(row: CommonMasterRow): CommonMaster {
  return {
    id: row.id,
    masterType: row.master_type,
    masterCode: row.master_code,
    masterName: row.master_name,
    description: row.description,
    parentId: row.parent_id,
    countryCode: row.country_code,
    displayOrder: row.display_order,
    isDefault: row.is_default,
    metadata: row.metadata,
  };
}

export class PostgresCommonMasterRepository implements CommonMasterRepository {
  constructor(private readonly db: DatabaseClient) {}

  async findActiveByType(masterType: string, parentId?: string, countryCode?: string): Promise<CommonMaster[]> {
    const result = await this.db.query<CommonMasterRow>(CommonMasterQueries.findActiveByType, [
      masterType,
      parentId ?? null,
      countryCode ?? null,
    ]);
    return result.rows.map(mapRowToCommonMaster);
  }

  async findActiveById(id: string, masterType: string): Promise<CommonMaster | null> {
    const result = await this.db.query<CommonMasterRow>(CommonMasterQueries.findActiveById, [id, masterType]);
    return result.rows[0] ? mapRowToCommonMaster(result.rows[0]) : null;
  }

  async findActiveByTypeAndCode(masterType: string, masterCode: string): Promise<CommonMaster | null> {
    const result = await this.db.query<CommonMasterRow>(CommonMasterQueries.findActiveByTypeAndCode, [masterType, masterCode]);
    return result.rows[0] ? mapRowToCommonMaster(result.rows[0]) : null;
  }
}

export const commonMasterRepository: CommonMasterRepository = new PostgresCommonMasterRepository(queryExecutor);
