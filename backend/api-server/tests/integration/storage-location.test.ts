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
let finishedGoodsWarehouseTypeId = '';
let stockyardTypeId = '';
let rackTypeId = '';
let mtUomId = '';

const testUserIds: string[] = [];

// The register endpoint is rate-limited (5 attempts per 15 minutes, shared across this whole
// test file's single app instance) - every test below reuses one of a small, fixed number of
// registered users/organizations instead of registering a fresh one per assertion.
async function registerAndLogin(suffix: string) {
  const agent = request.agent(app);
  const email = `storageloc-${suffix}-${randomUUID().slice(0, 8)}@erp-platform.local`;
  const password = 'CorrectHorseBattery1!';

  const registerResponse = await agent.post('/api/v1/auth/register').send({
    username: `storageloc${suffix}${randomUUID().slice(0, 6)}`,
    fullName: `Storage Location Test ${suffix}`,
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

async function createWarehouse(agent: ReturnType<typeof request.agent>, organizationId: string, branchId: string, warehouseCode: string, overrides: Record<string, unknown> = {}) {
  const response = await agent.post('/api/v1/warehouses').send(validWarehousePayload(organizationId, branchId, warehouseCode, overrides));
  expect(response.status).toBe(201);
  return response.body.data.warehouse.id as string;
}

function validStorageLocationPayload(organizationId: string, branchId: string, storageLocationCode: string, overrides: Record<string, unknown> = {}) {
  return {
    organizationId,
    branchId,
    storageLocationCode,
    storageLocationName: 'Raw Stone Stockyard',
    storageLocationTypeId: stockyardTypeId,
    inventoryTrackingEnabled: true,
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
      pool.query<{ id: string }>(`SELECT id FROM common_masters WHERE master_type = 'WAREHOUSE_TYPE' AND master_code = 'FINISHED_GOODS'`),
      pool.query<{ id: string }>(`SELECT id FROM common_masters WHERE master_type = 'STORAGE_LOCATION_TYPE' AND master_code = 'STOCKYARD'`),
      pool.query<{ id: string }>(`SELECT id FROM common_masters WHERE master_type = 'STORAGE_LOCATION_TYPE' AND master_code = 'RACK'`),
      pool.query<{ id: string }>(`SELECT id FROM common_masters WHERE master_type = 'CAPACITY_UOM' AND master_code = 'MT'`),
    ]);

    organizationTypeId = lookups[0].rows[0].id;
    industryTypeId = lookups[1].rows[0].id;
    tnStateId = lookups[2].rows[0].id;
    registeredOfficeId = lookups[3].rows[0].id;
    headOfficeId = lookups[4].rows[0].id;
    finishedGoodsWarehouseTypeId = lookups[5].rows[0].id;
    stockyardTypeId = lookups[6].rows[0].id;
    rackTypeId = lookups[7].rows[0].id;
    mtUomId = lookups[8].rows[0].id;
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
        await pool.query(
          `DELETE FROM storage_locations WHERE organization_id = ANY($1::bigint[]) AND parent_storage_location_id IS NOT NULL`,
          [orgIds],
        );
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

describe('Storage Location Management module (requires a reachable PostgreSQL database)', () => {
  it('rejects storage location creation without an authenticated session', async () => {
    if (!databaseAvailable) {
      console.warn('Skipping: no reachable PostgreSQL database for integration tests');
      return;
    }

    const response = await request(app).post('/api/v1/storage-locations').send(validStorageLocationPayload('1', '1', 'NOAUTH'));
    expect(response.status).toBe(401);
  });

  it('rejects anonymous access to the storage location list and summary', async () => {
    if (!databaseAvailable) return;

    expect((await request(app).get('/api/v1/storage-locations')).status).toBe(401);
    expect((await request(app).get('/api/v1/storage-locations/summary')).status).toBe(401);
  });

  it('supports the crusher-plant scenario: a branch-level storage location with no warehouse', async () => {
    if (!databaseAvailable) return;

    const { agent, organizationId } = await registerLoginAndSetUpOrganization('crusher', 'SL-CRUSHER');
    const branchId = await createBranch(agent, organizationId, 'SL-CP-01');

    const beforeSummary = await agent.get('/api/v1/storage-locations/summary');
    expect(beforeSummary.body.data.summary).toEqual({ total: 0, active: 0, inactive: 0 });

    const createResponse = await agent.post('/api/v1/storage-locations').send(
      validStorageLocationPayload(organizationId, branchId, 'SL-001', { storageLocationName: '10 MM Aggregate', capacity: 150, capacityUomId: mtUomId }),
    );
    expect(createResponse.status).toBe(201);
    const created = createResponse.body.data.storageLocation;
    expect(created.storageLocationCode).toBe('SL-001');
    expect(created.storageStructure).toBe('branch');
    expect(created.warehouseId).toBeNull();

    const storageLocationId: string = created.id;

    const viewResponse = await agent.get(`/api/v1/storage-locations/${storageLocationId}/view`);
    expect(viewResponse.status).toBe(200);
    const viewDetail = viewResponse.body.data.storageLocation;
    expect(viewDetail.storageLocationTypeName).toBe('Stockyard');
    expect(viewDetail.warehouseName).toBeNull();
    expect(viewDetail.capacityUomName).toBe('Metric Ton');

    const editResponse = await agent.get(`/api/v1/storage-locations/${storageLocationId}/edit`);
    expect(editResponse.status).toBe(200);
    expect(editResponse.body.data.storageLocation.warehouseId).toBeUndefined();

    const byBranchResponse = await agent.get(`/api/v1/storage-locations/by-branch/${branchId}`);
    expect(byBranchResponse.status).toBe(200);
    expect(byBranchResponse.body.data.storageLocations.map((item: { storageLocationCode: string }) => item.storageLocationCode)).toEqual(['SL-001']);

    const afterSummary = await agent.get('/api/v1/storage-locations/summary');
    expect(afterSummary.body.data.summary).toEqual({ total: 1, active: 1, inactive: 0 });

    const listByStructure = await agent.get('/api/v1/storage-locations').query({ organizationId, storageStructure: 'branch' });
    expect(listByStructure.body.data.totalCount).toBe(1);

    const today = new Date().toISOString().slice(0, 10);
    const matchingDateRange = await agent.get('/api/v1/storage-locations').query({ organizationId, createdAtFrom: today, createdAtTo: today });
    expect(matchingDateRange.status).toBe(200);
    expect(matchingDateRange.body.data.totalCount).toBe(1);

    const nonMatchingDateRange = await agent.get('/api/v1/storage-locations').query({ organizationId, createdAtFrom: '2099-01-01' });
    expect(nonMatchingDateRange.status).toBe(200);
    expect(nonMatchingDateRange.body.data.totalCount).toBe(0);

    const deactivateResponse = await agent.patch(`/api/v1/storage-locations/${storageLocationId}/status`).send({ storageLocationStatus: 'inactive' });
    expect(deactivateResponse.status).toBe(200);
    expect(deactivateResponse.body.data.storageLocation.storageLocationStatus).toBe('inactive');

    const reactivateResponse = await agent.patch(`/api/v1/storage-locations/${storageLocationId}/status`).send({ storageLocationStatus: 'active' });
    expect(reactivateResponse.status).toBe(200);
    expect(reactivateResponse.body.data.storageLocation.storageLocationStatus).toBe('active');

    // A storage location cannot be re-activated while its parent branch is inactive.
    await agent.patch(`/api/v1/storage-locations/${storageLocationId}/status`).send({ storageLocationStatus: 'inactive' });
    await pool.query(`UPDATE branches SET branch_status = 'inactive' WHERE id = $1`, [branchId]);
    const blockedReactivate = await agent.patch(`/api/v1/storage-locations/${storageLocationId}/status`).send({ storageLocationStatus: 'active' });
    expect(blockedReactivate.status).toBe(422);
    expect(blockedReactivate.body.errors).toEqual(expect.arrayContaining([expect.objectContaining({ field: 'storageLocationStatus' })]));
    await pool.query(`UPDATE branches SET branch_status = 'active' WHERE id = $1`, [branchId]);
    await agent.patch(`/api/v1/storage-locations/${storageLocationId}/status`).send({ storageLocationStatus: 'active' });

    // A duplicate code at the same branch-level scope is rejected.
    const dupCode = await agent.post('/api/v1/storage-locations').send(validStorageLocationPayload(organizationId, branchId, 'SL-001'));
    expect(dupCode.status).toBe(409);
    expect(dupCode.body.errors).toEqual(expect.arrayContaining([expect.objectContaining({ field: 'storageLocationCode' })]));
  });

  it('supports the manufacturing scenario: a warehouse-level storage location, and the same code allowed once at branch-level and once under a warehouse', async () => {
    if (!databaseAvailable) return;

    const { agent, organizationId } = await registerLoginAndSetUpOrganization('mfg', 'SL-MFG');
    const branchId = await createBranch(agent, organizationId, 'SL-MFG-BR');
    const warehouseId = await createWarehouse(agent, organizationId, branchId, 'SL-MFG-WH');

    const createResponse = await agent.post('/api/v1/storage-locations').send(
      validStorageLocationPayload(organizationId, branchId, 'RACK-A', {
        warehouseId,
        storageLocationName: 'Rack A',
        storageLocationTypeId: rackTypeId,
      }),
    );
    expect(createResponse.status).toBe(201);
    const created = createResponse.body.data.storageLocation;
    expect(created.storageStructure).toBe('warehouse');
    expect(created.warehouseId).toBe(warehouseId);

    const viewResponse = await agent.get(`/api/v1/storage-locations/${created.id}/view`);
    expect(viewResponse.body.data.storageLocation.warehouseName).toBe('Finished Goods Warehouse');

    const byWarehouseResponse = await agent.get(`/api/v1/storage-locations/by-warehouse/${warehouseId}`);
    expect(byWarehouseResponse.status).toBe(200);
    expect(byWarehouseResponse.body.data.storageLocations.map((item: { storageLocationCode: string }) => item.storageLocationCode)).toEqual(['RACK-A']);

    // The exact same code can also exist once directly under the branch (no warehouse) -
    // branch-level and warehouse-level uniqueness are enforced by two independent partial indexes.
    const branchLevelSameCode = await agent.post('/api/v1/storage-locations').send(validStorageLocationPayload(organizationId, branchId, 'RACK-A'));
    expect(branchLevelSameCode.status).toBe(201);
    expect(branchLevelSameCode.body.data.storageLocation.storageStructure).toBe('branch');

    // But a duplicate within the same warehouse scope is still rejected.
    const dupInWarehouse = await agent
      .post('/api/v1/storage-locations')
      .send(validStorageLocationPayload(organizationId, branchId, 'RACK-A', { warehouseId, storageLocationTypeId: rackTypeId }));
    expect(dupInWarehouse.status).toBe(409);
    expect(dupInWarehouse.body.errors).toEqual(expect.arrayContaining([expect.objectContaining({ field: 'storageLocationCode' })]));

    // A warehouse that does not belong to the selected branch is rejected.
    const otherBranchId = await createBranch(agent, organizationId, 'SL-MFG-BR-2');
    const crossBranchWarehouse = await agent
      .post('/api/v1/storage-locations')
      .send(validStorageLocationPayload(organizationId, otherBranchId, 'RACK-B', { warehouseId, storageLocationTypeId: rackTypeId }));
    expect(crossBranchWarehouse.status).toBe(422);
    expect(crossBranchWarehouse.body.errors).toEqual(expect.arrayContaining([expect.objectContaining({ field: 'warehouseId' })]));

    // A storage location cannot be re-activated while its parent warehouse is inactive.
    await agent.patch(`/api/v1/warehouses/${warehouseId}/status`).send({ warehouseStatus: 'inactive' });
    const blockedByWarehouse = await agent.patch(`/api/v1/storage-locations/${created.id}/status`).send({ storageLocationStatus: 'inactive' });
    expect(blockedByWarehouse.status).toBe(200);
    const reactivateBlocked = await agent.patch(`/api/v1/storage-locations/${created.id}/status`).send({ storageLocationStatus: 'active' });
    expect(reactivateBlocked.status).toBe(422);
    expect(reactivateBlocked.body.errors).toEqual(expect.arrayContaining([expect.objectContaining({ field: 'storageLocationStatus' })]));
    await agent.patch(`/api/v1/warehouses/${warehouseId}/status`).send({ warehouseStatus: 'active' });
  });

  it('enforces parent-storage-location hierarchy and scope rules', async () => {
    if (!databaseAvailable) return;

    const { agent, organizationId } = await registerLoginAndSetUpOrganization('hierarchy', 'SL-HIER');
    const branchId = await createBranch(agent, organizationId, 'SL-HIER-BR');

    const parentResponse = await agent.post('/api/v1/storage-locations').send(validStorageLocationPayload(organizationId, branchId, 'PARENT-01'));
    expect(parentResponse.status).toBe(201);
    const parentId = parentResponse.body.data.storageLocation.id as string;

    const childResponse = await agent
      .post('/api/v1/storage-locations')
      .send(validStorageLocationPayload(organizationId, branchId, 'CHILD-01', { parentStorageLocationId: parentId }));
    expect(childResponse.status).toBe(201);
    const childId = childResponse.body.data.storageLocation.id as string;

    // Making the parent a child of its own child would create a circular hierarchy.
    const circularAttempt = await agent
      .put(`/api/v1/storage-locations/${parentId}`)
      .send(validStorageLocationPayload(organizationId, branchId, 'PARENT-01', { parentStorageLocationId: childId }));
    expect(circularAttempt.status).toBe(422);
    expect(circularAttempt.body.errors).toEqual(expect.arrayContaining([expect.objectContaining({ field: 'parentStorageLocationId' })]));

    // A storage location cannot be its own parent.
    const selfParentAttempt = await agent
      .put(`/api/v1/storage-locations/${childId}`)
      .send(validStorageLocationPayload(organizationId, branchId, 'CHILD-01', { parentStorageLocationId: childId }));
    expect(selfParentAttempt.status).toBe(422);
    expect(selfParentAttempt.body.errors).toEqual(expect.arrayContaining([expect.objectContaining({ field: 'parentStorageLocationId' })]));

    // A parent from a different branch is rejected.
    const otherBranchId = await createBranch(agent, organizationId, 'SL-HIER-BR-2');
    const crossBranchParent = await agent
      .post('/api/v1/storage-locations')
      .send(validStorageLocationPayload(organizationId, otherBranchId, 'CHILD-02', { parentStorageLocationId: parentId }));
    expect(crossBranchParent.status).toBe(422);
    expect(crossBranchParent.body.errors).toEqual(expect.arrayContaining([expect.objectContaining({ field: 'parentStorageLocationId' })]));
  });

  it('enforces organization and branch access scope', async () => {
    if (!databaseAvailable) return;

    const ownerA = await registerLoginAndSetUpOrganization('scopea', 'SL-SCOPEA');
    const ownerB = await registerLoginAndSetUpOrganization('scopeb', 'SL-SCOPEB');
    const branchA = await createBranch(ownerA.agent, ownerA.organizationId, 'SL-SCOPE-BR-A');
    const branchB = await createBranch(ownerB.agent, ownerB.organizationId, 'SL-SCOPE-BR-B');

    // ownerB cannot create a storage location under ownerA's organization.
    const crossOrgCreate = await ownerB.agent.post('/api/v1/storage-locations').send(validStorageLocationPayload(ownerA.organizationId, branchA, 'ST-01'));
    expect(crossOrgCreate.status).toBe(404);

    // A branch that does not belong to the selected organization is rejected.
    const crossBranch = await ownerA.agent.post('/api/v1/storage-locations').send(validStorageLocationPayload(ownerA.organizationId, branchB, 'ST-02'));
    expect(crossBranch.status).toBe(422);
    expect(crossBranch.body.errors).toEqual(expect.arrayContaining([expect.objectContaining({ field: 'branchId' })]));
  });
});
