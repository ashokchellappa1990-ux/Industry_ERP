import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { createApp } from '../../src/app';
import { checkDatabaseHealth, closePool, pool } from '../../src/core/database/pool/pool';

const app = createApp();

let databaseAvailable = false;
let organizationTypeId = '';
let industryTypeId = '';
let tnStateId = '';
let registeredOfficeId = '';

const testUserIds: string[] = [];

async function registerAndLogin(suffix: string) {
  const agent = request.agent(app);
  const email = `purchaseconfig-${suffix}-${randomUUID().slice(0, 8)}@erp-platform.local`;
  const password = 'CorrectHorseBattery1!';

  const registerResponse = await agent.post('/api/v1/auth/register').send({
    username: `pc${suffix}${randomUUID().slice(0, 6)}`,
    fullName: `Purchase Config Test ${suffix}`,
    email,
    mobileNumber: `+1${Math.floor(1_000_000_000 + Math.random() * 8_999_999_999)}`,
    password,
    confirmPassword: password,
  });

  const userId: string = registerResponse.body.data.user.id;
  testUserIds.push(userId);

  await agent.post('/api/v1/auth/login').send({ email, password });

  return { agent, userId };
}

async function registerLoginAndSetUpOrganization(suffix: string, organizationCode: string) {
  const { agent, userId } = await registerAndLogin(suffix);

  const orgResponse = await agent.post('/api/v1/organizations').send({
    organizationName: 'Rock Solid Purchase Config Pvt Ltd',
    organizationCode,
    organizationTypeId,
    industryTypeId,
    countryCode: 'IN',
    baseCurrencyCode: 'INR',
    timezone: 'Asia/Kolkata',
    dateFormat: 'DD-MM-YYYY',
    numberFormat: 'EN_IN',
    languageCode: 'en',
    taxRegistrations: [],
    primaryContactPerson: 'Ashok Kumar',
    businessEmail: 'contact@rocksolidpurchaseconfig.example',
    mobileNumber: '+919876500066',
    addresses: [
      {
        addressTypeId: registeredOfficeId,
        addressLine1: 'Plot 12, Industrial Estate',
        countryCode: 'IN',
        stateId: tnStateId,
        city: 'Chennai',
        postalCode: '600001',
      },
    ],
    additionalContacts: [],
  });
  expect(orgResponse.status).toBe(201);

  return { agent, userId, organizationId: orgResponse.body.data.organization.id as string };
}

beforeAll(async () => {
  databaseAvailable = await checkDatabaseHealth();

  if (databaseAvailable) {
    const lookups = await Promise.all([
      pool.query<{ id: string }>(`SELECT id FROM common_masters WHERE master_type = 'ORGANIZATION_TYPE' AND master_code = 'PRIVATE_LIMITED'`),
      pool.query<{ id: string }>(`SELECT id FROM common_masters WHERE master_type = 'INDUSTRY_TYPE' AND master_code = 'CRUSHER'`),
      pool.query<{ id: string }>(`SELECT id FROM common_masters WHERE master_type = 'STATE' AND master_code = 'IN-TN'`),
      pool.query<{ id: string }>(`SELECT id FROM common_masters WHERE master_type = 'ADDRESS_TYPE' AND master_code = 'REGISTERED_OFFICE'`),
    ]);

    organizationTypeId = lookups[0].rows[0].id;
    industryTypeId = lookups[1].rows[0].id;
    tnStateId = lookups[2].rows[0].id;
    registeredOfficeId = lookups[3].rows[0].id;
  }
});

afterAll(async () => {
  if (databaseAvailable && testUserIds.length > 0) {
    const tenantRows = await pool.query<{ tenant_id: string }>(`SELECT tenant_id FROM user_tenant_memberships WHERE user_id = ANY($1::bigint[])`, [
      testUserIds,
    ]);
    const tenantIds = tenantRows.rows.map((row) => row.tenant_id);

    await pool.query(`DELETE FROM user_organization_memberships WHERE user_id = ANY($1::bigint[])`, [testUserIds]);
    await pool.query(`DELETE FROM user_tenant_memberships WHERE user_id = ANY($1::bigint[])`, [testUserIds]);

    if (tenantIds.length > 0) {
      const orgRows = await pool.query<{ id: string }>(`SELECT id FROM organizations WHERE tenant_id = ANY($1::bigint[])`, [tenantIds]);
      const orgIds = orgRows.rows.map((row) => row.id);
      if (orgIds.length > 0) {
        await pool.query(`DELETE FROM purchase_configs WHERE organization_id = ANY($1::bigint[])`, [orgIds]);
      }
      await pool.query(`DELETE FROM organizations WHERE tenant_id = ANY($1::bigint[])`, [tenantIds]);
      await pool.query(`DELETE FROM tenants WHERE id = ANY($1::bigint[])`, [tenantIds]);
    }

    await pool.query(`DELETE FROM user_credentials WHERE user_id = ANY($1::bigint[])`, [testUserIds]);
    await pool.query(`DELETE FROM users WHERE id = ANY($1::bigint[])`, [testUserIds]);
  }
  await closePool();
});

describe('Purchase Config module (requires a reachable PostgreSQL database)', () => {
  it('rejects anonymous access', async () => {
    if (!databaseAvailable) {
      console.warn('Skipping: no reachable PostgreSQL database for integration tests');
      return;
    }

    expect((await request(app).get('/api/v1/purchase-config').query({ organizationId: '1' })).status).toBe(401);
    expect((await request(app).put('/api/v1/purchase-config').send({ organizationId: '1' })).status).toBe(401);
  });

  it('get-or-creates sensible defaults (Transit Pass enabled, rate 0) on first access', async () => {
    if (!databaseAvailable) return;

    const { agent, organizationId } = await registerLoginAndSetUpOrganization('defaults', 'PC-DEF');

    const response = await agent.get('/api/v1/purchase-config').query({ organizationId });
    expect(response.status).toBe(200);
    expect(response.body.data.config.enableTransitPass).toBe(true);
    expect(Number(response.body.data.config.transitPassRatePerKg)).toBe(0);

    // Fetching again returns the same row, not a second one.
    const secondResponse = await agent.get('/api/v1/purchase-config').query({ organizationId });
    expect(secondResponse.body.data.config.id).toBe(response.body.data.config.id);
  });

  it('updates and persists the Transit Pass enable flag and rate', async () => {
    if (!databaseAvailable) return;

    const { agent, organizationId } = await registerLoginAndSetUpOrganization('update', 'PC-UPD');

    const updateResponse = await agent.put('/api/v1/purchase-config').send({
      organizationId,
      enableTransitPass: false,
      transitPassRatePerKg: 2.5,
    });
    expect(updateResponse.status).toBe(200);
    expect(updateResponse.body.data.config.enableTransitPass).toBe(false);
    expect(Number(updateResponse.body.data.config.transitPassRatePerKg)).toBe(2.5);

    const refetch = await agent.get('/api/v1/purchase-config').query({ organizationId });
    expect(refetch.body.data.config.enableTransitPass).toBe(false);
    expect(Number(refetch.body.data.config.transitPassRatePerKg)).toBe(2.5);
  });

  it('rejects a negative Transit Pass rate', async () => {
    if (!databaseAvailable) return;

    const { agent, organizationId } = await registerLoginAndSetUpOrganization('validation', 'PC-VAL');

    const response = await agent.put('/api/v1/purchase-config').send({
      organizationId,
      enableTransitPass: true,
      transitPassRatePerKg: -1,
    });
    expect(response.status).toBe(422);
  });

  it('rejects access to an organization the user does not belong to', async () => {
    if (!databaseAvailable) return;

    const { organizationId } = await registerLoginAndSetUpOrganization('owner', 'PC-OWN');
    const { agent: outsiderAgent } = await registerAndLogin('outsider');

    const response = await outsiderAgent.get('/api/v1/purchase-config').query({ organizationId });
    expect(response.status).toBe(404);
  });
});
