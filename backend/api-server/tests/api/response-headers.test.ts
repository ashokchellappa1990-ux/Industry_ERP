import request from 'supertest';
import { createApp } from '../../src/app';
import { closePool } from '../../src/core/database/pool/pool';

const app = createApp();

afterAll(async () => {
  await closePool();
});

describe('response caching headers', () => {
  // Every response here is cookie-session-scoped tenant/user data. Without Cache-Control: no-store
  // and with ETag left on, a shared browser HTTP cache (keyed only by URL, never by cookie) can
  // replay one signed-in user's response to the next user who signs in on the same browser profile
  // without a hard reload - a cross-tenant data leak, not just a staleness bug.
  it('sends Cache-Control: no-store and no ETag on API responses', async () => {
    const response = await request(app).post('/api/v1/auth/login').send({});

    expect(response.headers['cache-control']).toBe('no-store');
    expect(response.headers['etag']).toBeUndefined();
  });
});
