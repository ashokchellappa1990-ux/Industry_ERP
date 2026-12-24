import request from 'supertest';
import { createApp } from '../../src/app';
import { checkDatabaseHealth, closePool, pool } from '../../src/core/database/pool/pool';

const app = createApp();
const TEST_USERNAME = 'integration-availability-user';
const TEST_EMAIL = 'integration-availability-user@erp-platform.local';
const TEST_MOBILE = '+19999999995';
const TEST_PASSWORD = 'CorrectHorseBattery1!';

let databaseAvailable = false;

beforeAll(async () => {
  databaseAvailable = await checkDatabaseHealth();
});

afterAll(async () => {
  if (databaseAvailable) {
    await pool.query('DELETE FROM users WHERE LOWER(email) = LOWER($1)', [TEST_EMAIL]);
  }
  await closePool();
});

describe('GET /api/v1/auth/username-availability (requires a reachable PostgreSQL database)', () => {
  it('reports an unused username as available', async () => {
    if (!databaseAvailable) {
      console.warn('Skipping: no reachable PostgreSQL database for integration tests');
      return;
    }

    const response = await request(app).get('/api/v1/auth/username-availability').query({ username: TEST_USERNAME });

    expect(response.status).toBe(200);
    expect(response.body.data).toEqual({ username: TEST_USERNAME, available: true });
  });

  it('reports a registered username as taken, case-insensitively', async () => {
    if (!databaseAvailable) return;

    const registerResponse = await request(app).post('/api/v1/auth/register').send({
      username: TEST_USERNAME,
      fullName: 'Integration Availability User',
      email: TEST_EMAIL,
      mobileNumber: TEST_MOBILE,
      password: TEST_PASSWORD,
      confirmPassword: TEST_PASSWORD,
    });
    expect(registerResponse.status).toBe(201);

    const response = await request(app)
      .get('/api/v1/auth/username-availability')
      .query({ username: TEST_USERNAME.toUpperCase() });

    expect(response.status).toBe(200);
    expect(response.body.data.available).toBe(false);
  });
});
