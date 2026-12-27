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
let rawMaterialItemTypeId = '';
let nosUomId = '';
let rawMaterialSupplierTypeId = '';

const testUserIds: string[] = [];

async function registerAndLogin(suffix: string) {
  const agent = request.agent(app);
  const email = `supppconf-${suffix}-${randomUUID().slice(0, 8)}@erp-platform.local`;
  const password = 'CorrectHorseBattery1!';

  const registerResponse = await agent.post('/api/v1/auth/register').send({
    username: `sppc${suffix}${randomUUID().slice(0, 6)}`,
    fullName: `Supplier PP Config Test ${suffix}`,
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
    organizationName: 'Rock Solid Crushers Pvt Ltd',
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
    businessEmail: 'contact@rocksolidcrushers.example',
    mobileNumber: '+919876500022',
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

async function createItem(agent: ReturnType<typeof request.agent>, organizationId: string, itemCode: string) {
  const response = await agent.post('/api/v1/items').send({
    organizationId,
    itemTypeId: rawMaterialItemTypeId,
    baseUomId: nosUomId,
    itemCode,
    itemName: '20mm Aggregate',
    isStockItem: true,
  });
  expect(response.status).toBe(201);
  return response.body.data.item.id as string;
}

async function createSupplier(agent: ReturnType<typeof request.agent>, organizationId: string, supplierCode: string) {
  const response = await agent.post('/api/v1/suppliers').send({
    organizationId,
    supplierTypeId: rawMaterialSupplierTypeId,
    supplierName: 'Southern Stone Suppliers',
    supplierCode,
    addresses: [
      {
        addressLine1: 'No. 5, Quarry Road',
        countryCode: 'IN',
        stateId: tnStateId,
        city: 'Chennai',
      },
    ],
    contacts: [],
    taxRegistrations: [],
    bankAccounts: [],
  });
  expect(response.status).toBe(201);
  return response.body.data.supplier.id as string;
}

function validConfigPayload(organizationId: string, supplierId: string, itemId: string, overrides: Record<string, unknown> = {}) {
  return {
    organizationId,
    supplierId,
    itemId,
    ppRate: 150,
    effectiveFrom: '2026-01-01',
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
      pool.query<{ id: string }>(`SELECT id FROM common_masters WHERE master_type = 'ITEM_TYPE' AND master_code = 'RAW_MATERIAL'`),
      pool.query<{ id: string }>(`SELECT id FROM common_masters WHERE master_type = 'UOM' AND master_code = 'NOS'`),
      pool.query<{ id: string }>(`SELECT id FROM common_masters WHERE master_type = 'SUPPLIER_TYPE' AND master_code = 'RAW_MATERIAL'`),
    ]);

    organizationTypeId = lookups[0].rows[0].id;
    industryTypeId = lookups[1].rows[0].id;
    tnStateId = lookups[2].rows[0].id;
    registeredOfficeId = lookups[3].rows[0].id;
    rawMaterialItemTypeId = lookups[4].rows[0].id;
    nosUomId = lookups[5].rows[0].id;
    rawMaterialSupplierTypeId = lookups[6].rows[0].id;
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
        await pool.query(`DELETE FROM supplier_pp_configs WHERE organization_id = ANY($1::bigint[])`, [orgIds]);
        await pool.query(`DELETE FROM suppliers WHERE organization_id = ANY($1::bigint[])`, [orgIds]);
        await pool.query(`DELETE FROM items WHERE organization_id = ANY($1::bigint[])`, [orgIds]);
      }
      await pool.query(`DELETE FROM organizations WHERE tenant_id = ANY($1::bigint[])`, [tenantIds]);
      await pool.query(`DELETE FROM tenants WHERE id = ANY($1::bigint[])`, [tenantIds]);
    }

    await pool.query(`DELETE FROM user_credentials WHERE user_id = ANY($1::bigint[])`, [testUserIds]);
    await pool.query(`DELETE FROM users WHERE id = ANY($1::bigint[])`, [testUserIds]);
  }
  await closePool();
});

describe('Supplier PP Config module (requires a reachable PostgreSQL database)', () => {
  it('rejects config creation without an authenticated session', async () => {
    if (!databaseAvailable) {
      console.warn('Skipping: no reachable PostgreSQL database for integration tests');
      return;
    }

    const response = await request(app).post('/api/v1/supplier-pp-configs').send(validConfigPayload('1', '1', '1'));
    expect(response.status).toBe(401);
  });

  it('rejects anonymous access to the config list and applicable-rate lookup', async () => {
    if (!databaseAvailable) return;

    expect((await request(app).get('/api/v1/supplier-pp-configs')).status).toBe(401);
    expect(
      (await request(app).get('/api/v1/supplier-pp-configs/applicable-rate').query({ organizationId: '1', supplierId: '1', itemId: '1', asOfDate: '2026-01-01' }))
        .status,
    ).toBe(401);
  });

  it('creates, lists, edits and updates status for a Supplier PP Config', async () => {
    if (!databaseAvailable) return;

    const { agent, organizationId } = await registerLoginAndSetUpOrganization('happy', 'SPPC-HAPPY');
    const supplierId = await createSupplier(agent, organizationId, 'SUP-PPC-01');
    const itemId = await createItem(agent, organizationId, 'ITM-PPC-01');

    const createResponse = await agent.post('/api/v1/supplier-pp-configs').send(validConfigPayload(organizationId, supplierId, itemId));
    expect(createResponse.status).toBe(201);
    const created = createResponse.body.data.config;
    expect(created.supplierId).toBe(supplierId);
    expect(created.itemId).toBe(itemId);
    expect(Number(created.ppRate)).toBe(150);
    expect(created.configStatus).toBe('active');
    const configId: string = created.id;

    const listResponse = await agent.get('/api/v1/supplier-pp-configs').query({ organizationId });
    expect(listResponse.status).toBe(200);
    expect(listResponse.body.data.items.some((item: { id: string }) => item.id === configId)).toBe(true);

    const updateResponse = await agent
      .put(`/api/v1/supplier-pp-configs/${configId}`)
      .send(validConfigPayload(organizationId, supplierId, itemId, { ppRate: 175 }));
    expect(updateResponse.status).toBe(200);
    expect(Number(updateResponse.body.data.config.ppRate)).toBe(175);

    const statusResponse = await agent.patch(`/api/v1/supplier-pp-configs/${configId}/status`).send({ configStatus: 'inactive' });
    expect(statusResponse.status).toBe(200);
    expect(statusResponse.body.data.config.configStatus).toBe('inactive');
  });

  it('rejects a supplier or item that does not belong to the selected organization', async () => {
    if (!databaseAvailable) return;

    const { agent, organizationId } = await registerLoginAndSetUpOrganization('crossorg', 'SPPC-CROSS');
    const { agent: otherAgent, organizationId: otherOrganizationId } = await registerLoginAndSetUpOrganization('crossorg-other', 'SPPC-CROSS-OTH');
    const foreignSupplierId = await createSupplier(otherAgent, otherOrganizationId, 'SUP-PPC-FOREIGN');
    const foreignItemId = await createItem(otherAgent, otherOrganizationId, 'ITM-PPC-FOREIGN');
    const supplierId = await createSupplier(agent, organizationId, 'SUP-PPC-02');
    const itemId = await createItem(agent, organizationId, 'ITM-PPC-02');

    const badSupplier = await agent.post('/api/v1/supplier-pp-configs').send(validConfigPayload(organizationId, foreignSupplierId, itemId));
    expect(badSupplier.status).toBe(422);
    expect(badSupplier.body.errors).toEqual(expect.arrayContaining([expect.objectContaining({ field: 'supplierId' })]));

    const badItem = await agent.post('/api/v1/supplier-pp-configs').send(validConfigPayload(organizationId, supplierId, foreignItemId));
    expect(badItem.status).toBe(422);
    expect(badItem.body.errors).toEqual(expect.arrayContaining([expect.objectContaining({ field: 'itemId' })]));
  });

  it('rejects a duplicate supplier/item/effective-date combination', async () => {
    if (!databaseAvailable) return;

    const { agent, organizationId } = await registerLoginAndSetUpOrganization('dup', 'SPPC-DUP');
    const supplierId = await createSupplier(agent, organizationId, 'SUP-PPC-03');
    const itemId = await createItem(agent, organizationId, 'ITM-PPC-03');

    const first = await agent.post('/api/v1/supplier-pp-configs').send(validConfigPayload(organizationId, supplierId, itemId));
    expect(first.status).toBe(201);

    const duplicate = await agent.post('/api/v1/supplier-pp-configs').send(validConfigPayload(organizationId, supplierId, itemId));
    expect(duplicate.status).toBe(409);
  });

  it('resolves the applicable PP rate as of a date - the latest active row on or before that date', async () => {
    if (!databaseAvailable) return;

    const { agent, organizationId } = await registerLoginAndSetUpOrganization('rate', 'SPPC-RATE');
    const supplierId = await createSupplier(agent, organizationId, 'SUP-PPC-04');
    const itemId = await createItem(agent, organizationId, 'ITM-PPC-04');

    await agent.post('/api/v1/supplier-pp-configs').send(validConfigPayload(organizationId, supplierId, itemId, { ppRate: 100, effectiveFrom: '2026-01-01' }));
    const laterConfig = await agent
      .post('/api/v1/supplier-pp-configs')
      .send(validConfigPayload(organizationId, supplierId, itemId, { ppRate: 120, effectiveFrom: '2026-06-01' }));
    expect(laterConfig.status).toBe(201);

    // Before the first config's effective date: no applicable rate yet.
    const beforeAny = await agent
      .get('/api/v1/supplier-pp-configs/applicable-rate')
      .query({ organizationId, supplierId, itemId, asOfDate: '2025-12-31' });
    expect(beforeAny.status).toBe(200);
    expect(beforeAny.body.data.rate).toBeNull();

    // Between the two effective dates: the first (earlier) rate applies.
    const betweenBoth = await agent
      .get('/api/v1/supplier-pp-configs/applicable-rate')
      .query({ organizationId, supplierId, itemId, asOfDate: '2026-03-01' });
    expect(betweenBoth.status).toBe(200);
    expect(Number(betweenBoth.body.data.rate.ppRate)).toBe(100);

    // On/after the second effective date: the later (more recent) rate applies.
    const afterSecond = await agent
      .get('/api/v1/supplier-pp-configs/applicable-rate')
      .query({ organizationId, supplierId, itemId, asOfDate: '2026-07-01' });
    expect(afterSecond.status).toBe(200);
    expect(Number(afterSecond.body.data.rate.ppRate)).toBe(120);

    // Deactivating the later config falls back to the still-active earlier one.
    await agent.patch(`/api/v1/supplier-pp-configs/${laterConfig.body.data.config.id}/status`).send({ configStatus: 'inactive' });
    const afterDeactivation = await agent
      .get('/api/v1/supplier-pp-configs/applicable-rate')
      .query({ organizationId, supplierId, itemId, asOfDate: '2026-07-01' });
    expect(afterDeactivation.status).toBe(200);
    expect(Number(afterDeactivation.body.data.rate.ppRate)).toBe(100);
  });
});
