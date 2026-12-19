import type { QueryResultRow } from 'pg';
import { pool } from '../pool/pool';
import type { DatabaseClient, QueryResultLike } from '../connection/database-client.interface';

class PostgresQueryExecutor implements DatabaseClient {
  async query<T>(text: string, params?: unknown[]): Promise<QueryResultLike<T>> {
    const result = await pool.query<T & QueryResultRow>(text, params as unknown[]);
    return { rows: result.rows, rowCount: result.rowCount };
  }
}

export const queryExecutor: DatabaseClient = new PostgresQueryExecutor();
