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
  const email = `transco-${suffix}-${randomUUID().slice(0, 8)}@erp-platform.local`;
  const password = 'CorrectHorseBattery1!';

  const registerResponse = await agent.post('/api/v1/auth/register').send({
    username: `tc${suffix}${randomUUID().slice(0, 6)}`,
    fullName: `Transport Company Test ${suffix}`,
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
    organizationName: 'Rock Solid Logistics Pvt Ltd',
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
    businessEmail: 'contact@rocksolidlogistics.example',
    mobileNumber: '+919876500033',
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

function validTransportCompanyPayload(organizationId: string, transportCompanyCode: string, overrides: Record<string, unknown> = {}) {
  return {
    organizationId,
    transportCompanyCode,
    transportCompanyName: 'Southern Freight Movers',
    // A from-scratch, checksum-valid GSTIN fixture (not a copied "example" that might be wrong) -
    // same value supplier.test.ts's own VALID_GSTIN fixture uses.
    gstin: '33ABCPE1234F1ZI',
    addresses: [
      {
        addressLine1: 'No. 7, Transport Nagar',
        countryCode: 'IN',
        stateId: tnStateId,
        city: 'Chennai',
        postalCode: '600001',
      },
    ],
    contacts: [
      {
        contactPerson: 'Ravi Shankar',
        mobileNumber: '+919876512345',
      },
    ],
    ...overrides,
  };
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
        // transport_companies must go first - it holds the FK to the linked supplier row that
        // "transport company is also a supplier" creates underneath it.
        await pool.query(`DELETE FROM transport_companies WHERE organization_id = ANY($1::bigint[])`, [orgIds]);
        await pool.query(`DELETE FROM suppliers WHERE organization_id = ANY($1::bigint[])`, [orgIds]);
      }
      await pool.query(`DELETE FROM organizations WHERE tenant_id = ANY($1::bigint[])`, [tenantIds]);
      await pool.query(`DELETE FROM tenants WHERE id = ANY($1::bigint[])`, [tenantIds]);
    }

    await pool.query(`DELETE FROM user_credentials WHERE user_id = ANY($1::bigint[])`, [testUserIds]);
    await pool.query(`DELETE FROM users WHERE id = ANY($1::bigint[])`, [testUserIds]);
  }
  await closePool();
});

describe('Transport Company Master module (requires a reachable PostgreSQL database)', () => {
  it('rejects transport company creation without an authenticated session', async () => {
    if (!databaseAvailable) {
      console.warn('Skipping: no reachable PostgreSQL database for integration tests');
      return;
    }

    const response = await request(app).post('/api/v1/transport-companies').send(validTransportCompanyPayload('1', 'NOAUTH'));
    expect(response.status).toBe(401);
  });

  it('rejects anonymous access to the transport company list and summary', async () => {
    if (!databaseAvailable) return;

    expect((await request(app).get('/api/v1/transport-companies')).status).toBe(401);
    expect((await request(app).get('/api/v1/transport-companies/summary')).status).toBe(401);
  });

  it('creates, lists, views, edits and updates status for a transport company', async () => {
    if (!databaseAvailable) return;

    const { agent, organizationId } = await registerLoginAndSetUpOrganization('crud', 'TCO-CRUD');

    const createResponse = await agent.post('/api/v1/transport-companies').send(validTransportCompanyPayload(organizationId, 'TCO-001'));
    expect(createResponse.status).toBe(201);
    const transportCompanyId = createResponse.body.data.transportCompany.id as string;

    const listResponse = await agent.get('/api/v1/transport-companies').query({ organizationId });
    expect(listResponse.status).toBe(200);
    expect(listResponse.body.data.items.some((item: { id: string }) => item.id === transportCompanyId)).toBe(true);

    const optionsResponse = await agent.get('/api/v1/transport-companies/options').query({ organizationId });
    expect(optionsResponse.status).toBe(200);
    expect(optionsResponse.body.data.items.some((item: { id: string }) => item.id === transportCompanyId)).toBe(true);

    const viewResponse = await agent.get(`/api/v1/transport-companies/${transportCompanyId}/view`);
    expect(viewResponse.status).toBe(200);
    expect(viewResponse.body.data.transportCompany.transportCompanyCode).toBe('TCO-001');
    expect(viewResponse.body.data.transportCompany.transportCompanyName).toBe('Southern Freight Movers');
    expect(viewResponse.body.data.transportCompany.gstin).toBe('33ABCPE1234F1ZI');
    expect(viewResponse.body.data.transportCompany.addresses).toHaveLength(1);
    expect(viewResponse.body.data.transportCompany.addresses[0].city).toBe('Chennai');
    expect(viewResponse.body.data.transportCompany.contacts).toHaveLength(1);
    expect(viewResponse.body.data.transportCompany.contacts[0].contactPerson).toBe('Ravi Shankar');

    const editResponse = await agent.get(`/api/v1/transport-companies/${transportCompanyId}/edit`);
    expect(editResponse.status).toBe(200);
    expect(editResponse.body.data.transportCompany.transportCompanyCode).toBe('TCO-001');
    expect(editResponse.body.data.transportCompany.gstin).toBe('33ABCPE1234F1ZI');
    expect(editResponse.body.data.transportCompany.addresses).toHaveLength(1);

    // Every transport company is also a supplier (supplier_type_id = TRANSPORT) with the same
    // code/name, and the list's contact/phone/GSTIN columns resolve via that linked supplier.
    const linkedSupplier = await pool.query<{ supplier_type_id: string; supplier_code: string }>(
      `SELECT s.supplier_type_id, s.supplier_code FROM suppliers s JOIN transport_companies tc ON tc.supplier_id = s.id WHERE tc.id = $1`,
      [transportCompanyId],
    );
    expect(linkedSupplier.rows[0].supplier_code).toBe('TCO-001');
    const transportSupplierType = await pool.query<{ id: string }>(
      `SELECT id FROM common_masters WHERE master_type = 'SUPPLIER_TYPE' AND master_code = 'TRANSPORT'`,
    );
    expect(linkedSupplier.rows[0].supplier_type_id).toBe(transportSupplierType.rows[0].id);

    expect(listResponse.body.data.items.find((item: { id: string }) => item.id === transportCompanyId).gstin).toBe('33ABCPE1234F1ZI');

    const updateResponse = await agent
      .put(`/api/v1/transport-companies/${transportCompanyId}`)
      .send(validTransportCompanyPayload(organizationId, 'TCO-001', { transportCompanyName: 'Southern Freight Movers - Updated' }));
    expect(updateResponse.status).toBe(200);
    expect(updateResponse.body.data.transportCompany.transportCompanyName).toBe('Southern Freight Movers - Updated');

    const statusResponse = await agent.patch(`/api/v1/transport-companies/${transportCompanyId}/status`).send({ transportCompanyStatus: 'inactive' });
    expect(statusResponse.status).toBe(200);
    expect(statusResponse.body.data.transportCompany.transportCompanyStatus).toBe('inactive');
  });

  it('requires transportCompanyCode and transportCompanyName', async () => {
    if (!databaseAvailable) return;

    const { agent, organizationId } = await registerLoginAndSetUpOrganization('validation', 'TCO-VAL');

    const missingName = await agent.post('/api/v1/transport-companies').send({ organizationId, transportCompanyCode: 'TCO-BAD' });
    expect(missingName.status).toBe(422);
    expect(missingName.body.errors).toEqual(expect.arrayContaining([expect.objectContaining({ field: 'transportCompanyName' })]));
  });

  it('rejects a transport company code that already exists under the same organization', async () => {
    if (!databaseAvailable) return;

    const { agent, organizationId } = await registerLoginAndSetUpOrganization('dupcode', 'TCO-DUP');

    const first = await agent.post('/api/v1/transport-companies').send(validTransportCompanyPayload(organizationId, 'TCO-DUPCODE'));
    expect(first.status).toBe(201);

    const duplicate = await agent.post('/api/v1/transport-companies').send(validTransportCompanyPayload(organizationId, 'TCO-DUPCODE'));
    expect(duplicate.status).toBe(409);
  });
});
