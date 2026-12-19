import { readFileSync, readdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { pool, closePool } from './pool/pool';
import { logger } from '../logging/logger';

const MIGRATIONS_DIR = resolve(process.cwd(), '..', '..', 'database', 'migrations');

async function ensureMigrationsTable(): Promise<void> {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      id SERIAL PRIMARY KEY,
      filename VARCHAR(255) NOT NULL UNIQUE,
      applied_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
    )
  `);
}

function listMigrationFiles(): string[] {
  return readdirSync(MIGRATIONS_DIR)
    .filter((file) => file.endsWith('.sql'))
    .sort();
}

async function getAppliedMigrations(): Promise<Set<string>> {
  const result = await pool.query<{ filename: string }>('SELECT filename FROM schema_migrations');
  return new Set(result.rows.map((row) => row.filename));
}

async function applyMigration(filename: string): Promise<void> {
  const sql = readFileSync(resolve(MIGRATIONS_DIR, filename), 'utf-8');
  const client = await pool.connect();

  try {
    await client.query('BEGIN');
    await client.query(sql);
    await client.query('INSERT INTO schema_migrations (filename) VALUES ($1)', [filename]);
    await client.query('COMMIT');
    logger.info({ filename }, 'Migration applied');
  } catch (error) {
    await client.query('ROLLBACK');
    logger.error({ filename, err: error }, 'Migration failed, rolled back');
    throw error;
  } finally {
    client.release();
  }
}

async function runUp(): Promise<void> {
  await ensureMigrationsTable();
  const [files, applied] = await Promise.all([listMigrationFiles(), getAppliedMigrations()]);
  const pending = files.filter((file) => !applied.has(file));

  if (pending.length === 0) {
    logger.info('No pending migrations');
    return;
  }

  for (const file of pending) {
    await applyMigration(file);
  }
}

async function runStatus(): Promise<void> {
  await ensureMigrationsTable();
  const [files, applied] = await Promise.all([listMigrationFiles(), getAppliedMigrations()]);

  for (const file of files) {
    logger.info(`${applied.has(file) ? '[applied]' : '[pending]'} ${file}`);
  }
}

async function main(): Promise<void> {
  const command = process.argv[2] ?? 'up';

  if (command === 'up') {
    await runUp();
  } else if (command === 'status') {
    await runStatus();
  } else {
    throw new Error(`Unknown migrate command: ${command}`);
  }
}

main()
  .catch((error) => {
    logger.error({ err: error }, 'Migration run failed');
    process.exitCode = 1;
  })
  .finally(() => {
    void closePool();
  });
