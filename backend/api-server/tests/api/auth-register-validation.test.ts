import request from 'supertest';
import { createApp } from '../../src/app';
import { closePool } from '../../src/core/database/pool/pool';

const app = createApp();

afterAll(async () => {
  await closePool();
});

const validBody = {
  username: 'jane.doe',
  fullName: 'Jane Doe',
  email: 'jane.doe@erp-platform.local',
  mobileNumber: '+14155551234',
  password: 'CorrectHorseBattery1!',
  confirmPassword: 'CorrectHorseBattery1!',
};

describe('POST /api/v1/auth/register validation', () => {
  it('rejects an empty request body with field-level errors', async () => {
    const response = await request(app).post('/api/v1/auth/register').send({});

    expect(response.status).toBe(422);
    expect(response.body.success).toBe(false);
    const fields = response.body.errors.map((error: { field: string }) => error.field);
    expect(fields).toEqual(
      expect.arrayContaining(['username', 'fullName', 'email', 'mobileNumber', 'password', 'confirmPassword']),
    );
  });

  it('rejects a weak password', async () => {
    const response = await request(app)
      .post('/api/v1/auth/register')
      .send({ ...validBody, password: 'weak', confirmPassword: 'weak' });

    expect(response.status).toBe(422);
    expect(response.body.errors.some((error: { field: string }) => error.field === 'password')).toBe(true);
  });

  it('rejects mismatched password confirmation', async () => {
    const response = await request(app)
      .post('/api/v1/auth/register')
      .send({ ...validBody, confirmPassword: 'SomethingElse1!' });

    expect(response.status).toBe(422);
    expect(response.body.errors[0].field).toBe('confirmPassword');
    expect(response.body.errors[0].message).toMatch(/do not match/i);
  });

  it('rejects an invalid mobile number', async () => {
    const response = await request(app)
      .post('/api/v1/auth/register')
      .send({ ...validBody, mobileNumber: 'not-a-number' });

    expect(response.status).toBe(422);
    expect(response.body.errors.some((error: { field: string }) => error.field === 'mobileNumber')).toBe(true);
  });

  it('never echoes the submitted password back in the response', async () => {
    const response = await request(app)
      .post('/api/v1/auth/register')
      .send({ ...validBody, password: 'weak', confirmPassword: 'weak' });

    expect(JSON.stringify(response.body)).not.toContain(validBody.password);
  });
});
