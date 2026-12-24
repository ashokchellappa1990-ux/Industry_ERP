import request from 'supertest';
import { createApp } from '../../src/app';
import { checkDatabaseHealth, closePool, pool } from '../../src/core/database/pool/pool';
import { hashPassword } from '../../src/core/authentication/password-hasher';

const app = createApp();
const TEST_EMAIL = 'integration-test-user@erp-platform.local';
const TEST_PASSWORD = 'CorrectHorseBattery1!';

let databaseAvailable = false;

beforeAll(async () => {
  databaseAvailable = await checkDatabaseHealth();

  if (!databaseAvailable) {
    return;
  }

  const passwordHash = await hashPassword(TEST_PASSWORD);
  const userResult = await pool.query<{ id: string }>(
    `INSERT INTO users (username, email, mobile_number, full_name, account_status, email_verified_at)
     VALUES ('integration-test-user', $1, '+19999999999', 'Integration Test User', 'active', CURRENT_TIMESTAMP)
     ON CONFLICT (email_normalized) DO UPDATE
       SET failed_login_attempts = 0, locked_until = NULL
     RETURNING id`,
    [TEST_EMAIL],
  );
  await pool.query(
    `INSERT INTO user_credentials (user_id, password_hash, password_changed_at)
     VALUES ($1, $2, CURRENT_TIMESTAMP)
     ON CONFLICT (user_id) DO UPDATE SET password_hash = EXCLUDED.password_hash`,
    [userResult.rows[0].id, passwordHash],
  );
});

afterAll(async () => {
  if (databaseAvailable) {
    await pool.query('DELETE FROM users WHERE LOWER(email) = LOWER($1)', [TEST_EMAIL]);
  }
  await closePool();
});

describe('POST /api/v1/auth/login (requires a reachable PostgreSQL database)', () => {
  it('rejects an unknown email with a generic message', async () => {
    if (!databaseAvailable) {
      console.warn('Skipping: no reachable PostgreSQL database for integration tests');
      return;
    }

    const response = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'no-such-user@erp-platform.local', password: 'anything' });

    expect(response.status).toBe(401);
    expect(response.body.message).toMatch(/invalid email or password/i);
  });

  it('rejects a wrong password with the same generic message', async () => {
    if (!databaseAvailable) return;

    const response = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: TEST_EMAIL, password: 'wrong-password' });

    expect(response.status).toBe(401);
    expect(response.body.message).toMatch(/invalid email or password/i);
  });

  it('logs in successfully with correct credentials and sets a session cookie', async () => {
    if (!databaseAvailable) return;

    const response = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: TEST_EMAIL, password: TEST_PASSWORD });

    expect(response.status).toBe(200);
    expect(response.body.data.user.email).toBe(TEST_EMAIL);
    expect(response.body.data.user).not.toHaveProperty('passwordHash');
    expect(response.headers['set-cookie']).toBeDefined();
  });

  it('locks the account after repeated failed attempts', async () => {
    if (!databaseAvailable) return;

    for (let attempt = 0; attempt < 5; attempt += 1) {
      await request(app)
        .post('/api/v1/auth/login')
        .send({ email: TEST_EMAIL, password: 'wrong-password' });
    }

    const response = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: TEST_EMAIL, password: TEST_PASSWORD });

    expect(response.status).toBe(401);
    expect(response.body.message).toMatch(/locked/i);
  });
});
