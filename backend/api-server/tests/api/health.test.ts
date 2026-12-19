import request from 'supertest';
import { createApp } from '../../src/app';
import { closePool } from '../../src/core/database/pool/pool';

const app = createApp();

afterAll(async () => {
  await closePool();
});

describe('GET /health', () => {
  it('responds with a success envelope and a database status', async () => {
    const response = await request(app).get('/health');

    expect(response.status).toBe(200);
    expect(response.body.success).toBe(true);
    expect(['up', 'down']).toContain(response.body.data.database);
  });
});
