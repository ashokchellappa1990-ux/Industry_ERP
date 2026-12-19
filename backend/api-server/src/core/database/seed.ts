import { hashPassword } from '../authentication/password-hasher';
import { logger } from '../logging/logger';
import { closePool, pool } from './pool/pool';

const DEV_USER = {
  email: 'admin@erp-platform.local',
  password: 'DevPassword123!',
  fullName: 'Platform Administrator',
};

async function seed(): Promise<void> {
  const passwordHash = await hashPassword(DEV_USER.password);

  await pool.query(
    `
      INSERT INTO users (email, password_hash, full_name, is_active, email_verified_at)
      VALUES ($1, $2, $3, TRUE, CURRENT_TIMESTAMP)
      ON CONFLICT (LOWER(email)) DO UPDATE
        SET password_hash = EXCLUDED.password_hash
    `,
    [DEV_USER.email, passwordHash, DEV_USER.fullName],
  );

  logger.info(`Seeded development user: ${DEV_USER.email} / ${DEV_USER.password}`);
}

seed()
  .catch((error) => {
    logger.error({ err: error }, 'Seed failed');
    process.exitCode = 1;
  })
  .finally(() => {
    void closePool();
  });
