import type { PoolClient, QueryResultRow } from 'pg';
import { pool } from '../pool/pool';
import type { DatabaseClient, QueryResultLike } from '../connection/database-client.interface';

class TransactionClient implements DatabaseClient {
  constructor(private readonly client: PoolClient) {}

  async query<T>(text: string, params?: unknown[]): Promise<QueryResultLike<T>> {
    const result = await this.client.query<T & QueryResultRow>(text, params as unknown[]);
    return { rows: result.rows, rowCount: result.rowCount };
  }
}

export async function withTransaction<T>(work: (client: DatabaseClient) => Promise<T>): Promise<T> {
  const poolClient = await pool.connect();

  try {
    await poolClient.query('BEGIN');
    const result = await work(new TransactionClient(poolClient));
    await poolClient.query('COMMIT');
    return result;
  } catch (error) {
    await poolClient.query('ROLLBACK');
    throw error;
  } finally {
    poolClient.release();
  }
}
