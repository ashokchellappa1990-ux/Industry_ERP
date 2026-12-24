import request from 'supertest';
import { createApp } from '../../src/app';
import { closePool } from '../../src/core/database/pool/pool';

const app = createApp();

afterAll(async () => {
  await closePool();
});

describe('GET /api/v1/auth/username-availability validation', () => {
  it('rejects a missing username', async () => {
    const response = await request(app).get('/api/v1/auth/username-availability');

    expect(response.status).toBe(422);
    expect(response.body.errors.some((error: { field: string }) => error.field === 'username')).toBe(true);
  });

  it('rejects a username that is too short', async () => {
    const response = await request(app).get('/api/v1/auth/username-availability').query({ username: 'ab' });

    expect(response.status).toBe(422);
    expect(response.body.errors[0].field).toBe('username');
  });

  it('rejects a username with disallowed characters', async () => {
    const response = await request(app).get('/api/v1/auth/username-availability').query({ username: 'jane doe!' });

    expect(response.status).toBe(422);
    expect(response.body.errors[0].field).toBe('username');
  });
});
