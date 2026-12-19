import request from 'supertest';
import { createApp } from '../../src/app';
import { closePool } from '../../src/core/database/pool/pool';

const app = createApp();

afterAll(async () => {
  await closePool();
});

describe('POST /api/v1/auth/login validation', () => {
  it('rejects an empty request body with field-level errors', async () => {
    const response = await request(app).post('/api/v1/auth/login').send({});

    expect(response.status).toBe(422);
    expect(response.body.success).toBe(false);
    const fields = response.body.errors.map((error: { field: string }) => error.field);
    expect(fields).toEqual(expect.arrayContaining(['email', 'password']));
  });

  it('rejects an invalid email format', async () => {
    const response = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'not-an-email', password: 'something' });

    expect(response.status).toBe(422);
    expect(response.body.errors[0].field).toBe('email');
  });

  it('never echoes the submitted password back in the response', async () => {
    const response = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'not-an-email', password: 'super-secret-value' });

    expect(JSON.stringify(response.body)).not.toContain('super-secret-value');
  });
});
