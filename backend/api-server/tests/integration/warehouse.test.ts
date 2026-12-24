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
let headOfficeId = '';
let rawMaterialWarehouseTypeId = '';
let finishedGoodsWarehouseTypeId = '';
let mtUomId = '';

const testUserIds: string[] = [];

// The register endpoint is rate-limited (5 attempts per 15 minutes, shared across this whole
// test file's single app instance) - every test below reuses one of a small, fixed number of
// registered users/organizations instead of registering a fresh one per assertion.
async function registerAndLogin(suffix: string) {
  const agent = request.agent(app);
  const email = `warehouse-${suffix}-${randomUUID().slice(0, 8)}@erp-platform.local`;
  const password = 'CorrectHorseBattery1!';

  const registerResponse = await agent.post('/api/v1/auth/register').send({
    username: `warehouse${suffix}${randomUUID().slice(0, 6)}`,
    fullName: `Warehouse Test ${suffix}`,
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

function validBranchPayload(organizationId: string, branchCode: string, overrides: Record<string, unknown> = {}) {
  return {
    organizationId,
    branchEntityTypeId: headOfficeId,
    branchName: 'Chennai Head Office',
    branchCode,
    effectiveFrom: '2024-01-01',
    addresses: [
      {
        addressLine1: 'No. 1, Mount Road',
        countryCode: 'IN',
        stateId: tnStateId,
        city: 'Chennai',
        postalCode: '600002',
      },
    ],
    contacts: [
      {
        contactPerson: 'Ravi Shankar',
        mobileNumber: '+919876512345',
      },
    ],
    taxRegistrations: [],
    isPrimaryBranch: false,
    bankAccounts: [],
    ...overrides,
  };
}

async function createBranch(agent: ReturnType<typeof request.agent>, organizationId: string, branchCode: string, overrides: Record<string, unknown> = {}) {
  const response = await agent.post('/api/v1/branches').send(validBranchPayload(organizationId, branchCode, overrides));
  expect(response.status).toBe(201);
  return response.body.data.branch.id as string;
}

function validWarehousePayload(organizationId: string, branchId: string, warehouseCode: string, overrides: Record<string, unknown> = {}) {
  return {
    organizationId,
    branchId,
    warehouseCode,
    warehouseName: 'Finished Goods Warehouse',
    warehouseTypeId: finishedGoodsWarehouseTypeId,
    addresses: [
      {
        addressLine1: 'Shed 4, Logistics Park',
        countryCode: 'IN',
        stateId: tnStateId,
        city: 'Chennai',
        postalCode: '600003',
      },
    ],
    contacts: [],
    isDefault: false,
    storageLocationTrackingEnabled: true,
    allowMultipleProducts: true,
    allowNegativeStock: false,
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
      pool.query<{ id: string }>(`SELECT id FROM common_masters WHERE master_type = 'BRANCH_ENTITY_TYPE' AND master_code = 'HEAD_OFFICE'`),
      pool.query<{ id: string }>(`SELECT id FROM common_masters WHERE master_type = 'WAREHOUSE_TYPE' AND master_code = 'RAW_MATERIAL'`),
      pool.query<{ id: string }>(`SELECT id FROM common_masters WHERE master_type = 'WAREHOUSE_TYPE' AND master_code = 'FINISHED_GOODS'`),
      pool.query<{ id: string }>(`SELECT id FROM common_masters WHERE master_type = 'CAPACITY_UOM' AND master_code = 'MT'`),
    ]);

    organizationTypeId = lookups[0].rows[0].id;
    industryTypeId = lookups[1].rows[0].id;
    tnStateId = lookups[2].rows[0].id;
    registeredOfficeId = lookups[3].rows[0].id;
    headOfficeId = lookups[4].rows[0].id;
    rawMaterialWarehouseTypeId = lookups[5].rows[0].id;
    finishedGoodsWarehouseTypeId = lookups[6].rows[0].id;
    mtUomId = lookups[7].rows[0].id;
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
        await pool.query(`DELETE FROM storage_locations WHERE organization_id = ANY($1::bigint[])`, [orgIds]);
        await pool.query(`DELETE FROM warehouses WHERE organization_id = ANY($1::bigint[])`, [orgIds]);
        await pool.query(`DELETE FROM bank_accounts WHERE branch_id IN (SELECT id FROM branches WHERE organization_id = ANY($1::bigint[]))`, [
          orgIds,
        ]);
        await pool.query(`DELETE FROM branches WHERE organization_id = ANY($1::bigint[])`, [orgIds]);
        // Shared addresses/contacts/tax_registrations rows for organizations, branches and
        // warehouses are all removed automatically via ON DELETE CASCADE from their owner FK.
      }
      await pool.query(`DELETE FROM organizations WHERE tenant_id = ANY($1::bigint[])`, [tenantIds]);
      await pool.query(`DELETE FROM tenants WHERE id = ANY($1::bigint[])`, [tenantIds]);
    }

    await pool.query(`DELETE FROM user_credentials WHERE user_id = ANY($1::bigint[])`, [testUserIds]);
    await pool.query(`DELETE FROM users WHERE id = ANY($1::bigint[])`, [testUserIds]);
  }
  await closePool();
});

describe('Warehouse Management module (requires a reachable PostgreSQL database)', () => {
  it('rejects warehouse creation without an authenticated session', async () => {
    if (!databaseAvailable) {
      console.warn('Skipping: no reachable PostgreSQL database for integration tests');
      return;
    }

    const response = await request(app).post('/api/v1/warehouses').send(validWarehousePayload('1', '1', 'NOAUTH'));
    expect(response.status).toBe(401);
  });

  it('rejects anonymous access to the warehouse list and summary', async () => {
    if (!databaseAvailable) return;

    expect((await request(app).get('/api/v1/warehouses')).status).toBe(401);
    expect((await request(app).get('/api/v1/warehouses/summary')).status).toBe(401);
  });

  it('creates, lists, views, edits, updates status, and enforces warehouse-level validation rules', async () => {
    if (!databaseAvailable) return;

    const { agent, organizationId } = await registerLoginAndSetUpOrganization('happy', 'WH-HAPPY');
    const branchId = await createBranch(agent, organizationId, 'WH-BR-01');

    const beforeSummary = await agent.get('/api/v1/warehouses/summary');
    expect(beforeSummary.body.data.summary).toEqual({ total: 0, active: 0, inactive: 0 });

    const createResponse = await agent.post('/api/v1/warehouses').send(
      validWarehousePayload(organizationId, branchId, 'FG-01', { isDefault: true, capacity: 500, capacityUomId: mtUomId }),
    );
    expect(createResponse.status).toBe(201);
    const created = createResponse.body.data.warehouse;
    expect(created.warehouseCode).toBe('FG-01');
    expect(created.organizationName).toBeTruthy();
    expect(created.isDefault).toBe(true);

    const warehouseId: string = created.id;

    const afterSummary = await agent.get('/api/v1/warehouses/summary');
    expect(afterSummary.body.data.summary).toEqual({ total: 1, active: 1, inactive: 0 });

    const listResponse = await agent.get('/api/v1/warehouses').query({ search: 'FG-01' });
    expect(listResponse.status).toBe(200);
    expect(listResponse.body.data.items).toHaveLength(1);
    expect(listResponse.body.data.totalCount).toBe(1);
    expect(listResponse.body.data.items[0].warehouseCode).toBe('FG-01');

    const today = new Date().toISOString().slice(0, 10);
    const matchingDateRange = await agent.get('/api/v1/warehouses').query({ search: 'FG-01', createdAtFrom: today, createdAtTo: today });
    expect(matchingDateRange.status).toBe(200);
    expect(matchingDateRange.body.data.totalCount).toBe(1);

    const nonMatchingDateRange = await agent.get('/api/v1/warehouses').query({ search: 'FG-01', createdAtFrom: '2099-01-01' });
    expect(nonMatchingDateRange.status).toBe(200);
    expect(nonMatchingDateRange.body.data.totalCount).toBe(0);

    const byBranchResponse = await agent.get(`/api/v1/warehouses/by-branch/${branchId}`);
    expect(byBranchResponse.status).toBe(200);
    expect(byBranchResponse.body.data.warehouses.map((w: { warehouseCode: string }) => w.warehouseCode)).toEqual(['FG-01']);

    const viewResponse = await agent.get(`/api/v1/warehouses/${warehouseId}/view`);
    expect(viewResponse.status).toBe(200);
    const viewDetail = viewResponse.body.data.warehouse;
    expect(viewDetail.warehouseCode).toBe('FG-01');
    expect(viewDetail.warehouseTypeName).toBe('Finished Goods');
    expect(viewDetail.capacityUomName).toBe('Metric Ton');
    expect(viewDetail.storageLocationCount).toBe(0);
    expect(viewDetail.addresses).toHaveLength(1);
    expect(viewDetail.addresses[0].city).toBe('Chennai');
    expect(viewDetail.addresses[0].countryName).toBeTruthy();
    expect(viewDetail.addresses[0].stateName).toBeTruthy();
    expect(viewDetail.contacts).toHaveLength(0);

    const editResponse = await agent.get(`/api/v1/warehouses/${warehouseId}/edit`);
    expect(editResponse.status).toBe(200);
    expect(editResponse.body.data.warehouse.warehouseCode).toBe('FG-01');

    const updateResponse = await agent.put(`/api/v1/warehouses/${warehouseId}`).send(
      validWarehousePayload(organizationId, branchId, 'FG-01-RENAMED', { warehouseName: 'Finished Goods Warehouse Renamed', isDefault: true }),
    );
    expect(updateResponse.status).toBe(200);
    expect(updateResponse.body.data.warehouse.warehouseCode).toBe('FG-01-RENAMED');

    const deactivateResponse = await agent.patch(`/api/v1/warehouses/${warehouseId}/status`).send({ warehouseStatus: 'inactive' });
    expect(deactivateResponse.status).toBe(200);
    expect(deactivateResponse.body.data.warehouse.warehouseStatus).toBe('inactive');

    const summaryAfterDeactivate = await agent.get('/api/v1/warehouses/summary');
    expect(summaryAfterDeactivate.body.data.summary).toEqual({ total: 1, active: 0, inactive: 1 });

    const reactivateResponse = await agent.patch(`/api/v1/warehouses/${warehouseId}/status`).send({ warehouseStatus: 'active' });
    expect(reactivateResponse.status).toBe(200);
    expect(reactivateResponse.body.data.warehouse.warehouseStatus).toBe('active');

    // A second, non-default warehouse under the same branch.
    const secondWarehouse = await agent.post('/api/v1/warehouses').send(
      validWarehousePayload(organizationId, branchId, 'RM-01', { warehouseTypeId: rawMaterialWarehouseTypeId, warehouseName: 'Raw Material Warehouse' }),
    );
    expect(secondWarehouse.status).toBe(201);
    expect(secondWarehouse.body.data.warehouse.warehouseTypeName).toBe('Raw Material');
    expect(secondWarehouse.body.data.warehouse.isDefault).toBe(false);

    // A duplicate warehouse code within the same branch is rejected.
    const dupCode = await agent.post('/api/v1/warehouses').send(validWarehousePayload(organizationId, branchId, 'FG-01-RENAMED'));
    expect(dupCode.status).toBe(409);
    expect(dupCode.body.errors).toEqual(expect.arrayContaining([expect.objectContaining({ field: 'warehouseCode' })]));

    // A state that does not belong to the selected country is rejected.
    const badState = await agent.post('/api/v1/warehouses').send(
      validWarehousePayload(organizationId, branchId, 'BS-01', {
        addresses: [{ addressLine1: 'Shed 4, Logistics Park', countryCode: 'US', stateId: tnStateId, city: 'Chennai', postalCode: '600003' }],
      }),
    );
    expect(badState.status).toBe(422);
    expect(badState.body.errors).toEqual(expect.arrayContaining([expect.objectContaining({ field: 'addresses.0.stateId' })]));

    // A non-numeric warehouse id is rejected by path/body param validation before hitting the DB.
    expect((await agent.get('/api/v1/warehouses/not-a-number/view')).status).toBe(422);
    expect((await agent.put('/api/v1/warehouses/not-a-number').send(validWarehousePayload(organizationId, branchId, 'BADID-01'))).status).toBe(422);

    // A warehouse cannot be created while its parent branch is inactive.
    await pool.query(`UPDATE branches SET branch_status = 'inactive' WHERE id = $1`, [branchId]);
    const inactiveBranchAttempt = await agent.post('/api/v1/warehouses').send(validWarehousePayload(organizationId, branchId, 'IB-01'));
    expect(inactiveBranchAttempt.status).toBe(422);
    expect(inactiveBranchAttempt.body.errors).toEqual(expect.arrayContaining([expect.objectContaining({ field: 'branchId' })]));
    await pool.query(`UPDATE branches SET branch_status = 'active' WHERE id = $1`, [branchId]);

    // A warehouse cannot be created while its parent organization is inactive; restore afterwards.
    await pool.query(`UPDATE organizations SET organization_status = 'inactive' WHERE id = $1`, [organizationId]);
    const inactiveOrgAttempt = await agent.post('/api/v1/warehouses').send(validWarehousePayload(organizationId, branchId, 'IO-01'));
    expect(inactiveOrgAttempt.status).toBe(422);
    expect(inactiveOrgAttempt.body.errors).toEqual(expect.arrayContaining([expect.objectContaining({ field: 'organizationId' })]));
    await pool.query(`UPDATE organizations SET organization_status = 'active' WHERE id = $1`, [organizationId]);

    // Marking a new warehouse as default replaces the existing default warehouse on this branch.
    const newDefault = await agent.post('/api/v1/warehouses').send(validWarehousePayload(organizationId, branchId, 'DEF-02', { isDefault: true }));
    expect(newDefault.status).toBe(201);
    expect(newDefault.body.data.warehouse.isDefault).toBe(true);

    const originalDefaultAfter = await agent.get(`/api/v1/warehouses/${warehouseId}/view`);
    expect(originalDefaultAfter.body.data.warehouse.isDefault).toBe(false);

    // A warehouse cannot be re-activated while its parent branch is inactive.
    await agent.patch(`/api/v1/warehouses/${warehouseId}/status`).send({ warehouseStatus: 'inactive' });
    await pool.query(`UPDATE branches SET branch_status = 'inactive' WHERE id = $1`, [branchId]);
    const reactivateBlocked = await agent.patch(`/api/v1/warehouses/${warehouseId}/status`).send({ warehouseStatus: 'active' });
    expect(reactivateBlocked.status).toBe(422);
    expect(reactivateBlocked.body.errors).toEqual(expect.arrayContaining([expect.objectContaining({ field: 'warehouseStatus' })]));
    await pool.query(`UPDATE branches SET branch_status = 'active' WHERE id = $1`, [branchId]);
  });

  it('enforces organization and branch access scope', async () => {
    if (!databaseAvailable) return;

    const ownerA = await registerLoginAndSetUpOrganization('parenta', 'WH-PARENTA');
    const ownerB = await registerLoginAndSetUpOrganization('parentb', 'WH-PARENTB');
    const branchA = await createBranch(ownerA.agent, ownerA.organizationId, 'WH-BR-A');
    const branchB = await createBranch(ownerB.agent, ownerB.organizationId, 'WH-BR-B');

    // ownerB cannot create a warehouse under ownerA's organization.
    const crossOrgCreate = await ownerB.agent.post('/api/v1/warehouses').send(validWarehousePayload(ownerA.organizationId, branchA, 'ST-01'));
    expect(crossOrgCreate.status).toBe(404);

    // A branch that does not belong to the selected organization is rejected.
    const crossBranch = await ownerA.agent.post('/api/v1/warehouses').send(validWarehousePayload(ownerA.organizationId, branchB, 'ST-02'));
    expect(crossBranch.status).toBe(422);
    expect(crossBranch.body.errors).toEqual(expect.arrayContaining([expect.objectContaining({ field: 'branchId' })]));
  });
});
