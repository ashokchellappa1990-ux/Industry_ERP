import type { DatabaseClient } from '../../../../core/database/connection/database-client.interface';
import { queryExecutor } from '../../../../core/database/query-executor/query-executor';
import { AuthAuditQueries } from '../../queries/auth-audit.queries';
import type { AuthAuditEvent } from '../../types/auth.types';
import type { AuthAuditRepository } from '../interfaces/auth-audit.repository';

export class PostgresAuthAuditRepository implements AuthAuditRepository {
  constructor(private readonly db: DatabaseClient) {}

  async record(event: AuthAuditEvent): Promise<void> {
    await this.db.query(AuthAuditQueries.insert, [
      event.userId,
      event.eventType,
      event.ipAddress,
      event.userAgent,
      JSON.stringify(event.metadata ?? {}),
    ]);
  }
}

export const authAuditRepository: AuthAuditRepository = new PostgresAuthAuditRepository(queryExecutor);
