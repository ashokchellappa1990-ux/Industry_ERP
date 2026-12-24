import { hashPassword } from '../authentication/password-hasher';
import { logger } from '../logging/logger';
import { closePool, pool } from './pool/pool';

const DEV_USER = {
  username: 'admin',
  email: 'admin@erp-platform.local',
  mobileNumber: '+10000000000',
  password: 'DevPassword123!',
  fullName: 'Platform Administrator',
};

async function seed(): Promise<void> {
  const passwordHash = await hashPassword(DEV_USER.password);

  const userResult = await pool.query<{ id: string }>(
    `
      INSERT INTO users (username, email, mobile_number, full_name, account_status, email_verified_at)
      VALUES ($1, $2, $3, $4, 'active', CURRENT_TIMESTAMP)
      ON CONFLICT (email_normalized) DO UPDATE
        SET username = EXCLUDED.username, mobile_number = EXCLUDED.mobile_number
      RETURNING id
    `,
    [DEV_USER.username, DEV_USER.email, DEV_USER.mobileNumber, DEV_USER.fullName],
  );

  const userId = userResult.rows[0].id;

  await pool.query(
    `
      INSERT INTO user_credentials (user_id, password_hash, password_changed_at)
      VALUES ($1, $2, CURRENT_TIMESTAMP)
      ON CONFLICT (user_id) DO UPDATE
        SET password_hash = EXCLUDED.password_hash, password_changed_at = CURRENT_TIMESTAMP
    `,
    [userId, passwordHash],
  );

  logger.info(`Seeded development user: ${DEV_USER.email} (username: ${DEV_USER.username}) / ${DEV_USER.password}`);
}

seed()
  .catch((error) => {
    logger.error({ err: error }, 'Seed failed');
    process.exitCode = 1;
  })
  .finally(() => {
    void closePool();
  });
