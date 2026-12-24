import request from 'supertest';
import { createApp } from '../../src/app';
import { checkDatabaseHealth, closePool, pool } from '../../src/core/database/pool/pool';

const app = createApp();
const TEST_USERNAME = 'integration-register-user';
const TEST_EMAIL = 'integration-register-user@erp-platform.local';
const TEST_MOBILE = '+19999999998';
const TEST_PASSWORD = 'CorrectHorseBattery1!';

let databaseAvailable = false;

beforeAll(async () => {
  databaseAvailable = await checkDatabaseHealth();
});

afterEach(async () => {
  if (databaseAvailable) {
    await pool.query('DELETE FROM users WHERE LOWER(email) = LOWER($1)', [TEST_EMAIL]);
  }
});

afterAll(async () => {
  await closePool();
});

describe('POST /api/v1/auth/register (requires a reachable PostgreSQL database)', () => {
  it('creates an active account and allows it to log in immediately', async () => {
    if (!databaseAvailable) {
      console.warn('Skipping: no reachable PostgreSQL database for integration tests');
      return;
    }

    const registerResponse = await request(app).post('/api/v1/auth/register').send({
      username: TEST_USERNAME,
      fullName: 'Integration Register User',
      email: TEST_EMAIL,
      mobileNumber: TEST_MOBILE,
      password: TEST_PASSWORD,
      confirmPassword: TEST_PASSWORD,
    });

    expect(registerResponse.status).toBe(201);
    expect(registerResponse.body.data.user.username).toBe(TEST_USERNAME);
    expect(registerResponse.body.data.user.accountStatus).toBe('active');
    expect(registerResponse.body.data.user).not.toHaveProperty('passwordHash');

    const loginResponse = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: TEST_EMAIL, password: TEST_PASSWORD });

    expect(loginResponse.status).toBe(200);
    expect(loginResponse.body.data.user.email).toBe(TEST_EMAIL);
  });

  it('rejects a duplicate email with 409 and a field-level error', async () => {
    if (!databaseAvailable) return;

    const body = {
      username: TEST_USERNAME,
      fullName: 'Integration Register User',
      email: TEST_EMAIL,
      mobileNumber: TEST_MOBILE,
      password: TEST_PASSWORD,
      confirmPassword: TEST_PASSWORD,
    };

    const first = await request(app).post('/api/v1/auth/register').send(body);
    expect(first.status).toBe(201);

    const second = await request(app)
      .post('/api/v1/auth/register')
      .send({ ...body, username: 'another-username', mobileNumber: '+19999999997' });

    expect(second.status).toBe(409);
    expect(second.body.errors[0].field).toBe('email');
  });

  it('rejects a duplicate username with 409', async () => {
    if (!databaseAvailable) return;

    const body = {
      username: TEST_USERNAME,
      fullName: 'Integration Register User',
      email: TEST_EMAIL,
      mobileNumber: TEST_MOBILE,
      password: TEST_PASSWORD,
      confirmPassword: TEST_PASSWORD,
    };

    const first = await request(app).post('/api/v1/auth/register').send(body);
    expect(first.status).toBe(201);

    const second = await request(app)
      .post('/api/v1/auth/register')
      .send({ ...body, email: 'another-email@erp-platform.local', mobileNumber: '+19999999996' });

    expect(second.status).toBe(409);
    expect(second.body.errors[0].field).toBe('username');
  });
});
