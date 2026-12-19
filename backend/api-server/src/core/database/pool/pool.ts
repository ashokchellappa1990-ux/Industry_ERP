import { Pool } from 'pg';
import { databaseConfig } from '../../../config/database.config';
import { logger } from '../../logging/logger';

export const pool = new Pool(databaseConfig);

pool.on('error', (error) => {
  logger.error({ err: error }, 'Unexpected error on idle PostgreSQL client');
});

export async function checkDatabaseHealth(): Promise<boolean> {
  try {
    await pool.query('SELECT 1');
    return true;
  } catch (error) {
    logger.error({ err: error }, 'Database health check failed');
    return false;
  }
}

export async function closePool(): Promise<void> {
  await pool.end();
}
