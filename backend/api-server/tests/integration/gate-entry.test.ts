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
let retailCustomerTypeId = '';
let rawMaterialSupplierTypeId = '';
let rawMaterialItemTypeId = '';
let nosUomId = '';

const testUserIds: string[] = [];

async function registerAndLogin(suffix: string) {
  const agent = request.agent(app);
  const email = `gateentry-${suffix}-${randomUUID().slice(0, 8)}@erp-platform.local`;
  const password = 'CorrectHorseBattery1!';

  const registerResponse = await agent.post('/api/v1/auth/register').send({
    username: `ge${suffix}${randomUUID().slice(0, 6)}`,
    fullName: `Gate Entry Test ${suffix}`,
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

async function setUpOrganization(agent: ReturnType<typeof request.agent>, organizationCode: string) {
  const orgResponse = await agent.post('/api/v1/organizations').send({
    organizationName: 'Rock Solid Gate Entry Pvt Ltd',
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
    businessEmail: 'contact@rocksolidgateentry.example',
    mobileNumber: '+919876500077',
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
  return orgResponse.body.data.organization.id as string;
}

async function createBranch(agent: ReturnType<typeof request.agent>, organizationId: string, branchCode: string) {
  const response = await agent.post('/api/v1/branches').send({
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
    contacts: [{ contactPerson: 'Ravi Shankar', mobileNumber: '+919876512345' }],
    taxRegistrations: [],
    isPrimaryBranch: false,
    bankAccounts: [],
  });
  expect(response.status).toBe(201);
  return response.body.data.branch.id as string;
}

async function createVehicle(agent: ReturnType<typeof request.agent>, organizationId: string, vehicleNo: string) {
  const response = await agent.post('/api/v1/vehicles').send({ organizationId, vehicleNo });
  expect(response.status).toBe(201);
  return response.body.data.vehicle.id as string;
}

async function createTransportCompany(agent: ReturnType<typeof request.agent>, organizationId: string, code: string) {
  const response = await agent.post('/api/v1/transport-companies').send({
    organizationId,
    transportCompanyCode: code,
    transportCompanyName: 'Southern Freight Movers',
    addresses: [{ addressLine1: 'No. 7, Transport Nagar', countryCode: 'IN', stateId: tnStateId, city: 'Chennai', postalCode: '600001' }],
  });
  expect(response.status).toBe(201);
  return response.body.data.transportCompany.id as string;
}

async function createCustomer(agent: ReturnType<typeof request.agent>, organizationId: string, code: string) {
  const response = await agent.post('/api/v1/customers').send({
    organizationId,
    customerTypeId: retailCustomerTypeId,
    customerName: 'Southern Stone Buyers',
    customerCode: code,
    addresses: [{ addressLine1: 'No. 5, Market Road', countryCode: 'IN', stateId: tnStateId, city: 'Chennai' }],
    contacts: [],
    taxRegistrations: [],
    bankAccounts: [],
  });
  expect(response.status).toBe(201);
  return response.body.data.customer.id as string;
}

async function createSupplier(agent: ReturnType<typeof request.agent>, organizationId: string, code: string) {
  const response = await agent.post('/api/v1/suppliers').send({
    organizationId,
    supplierTypeId: rawMaterialSupplierTypeId,
    supplierName: 'Southern Stone Suppliers',
    supplierCode: code,
    addresses: [{ addressLine1: 'No. 5, Quarry Road', countryCode: 'IN', stateId: tnStateId, city: 'Chennai' }],
    contacts: [],
    taxRegistrations: [],
    bankAccounts: [],
  });
  expect(response.status).toBe(201);
  return response.body.data.supplier.id as string;
}

async function createItem(agent: ReturnType<typeof request.agent>, organizationId: string, code: string) {
  const response = await agent.post('/api/v1/items').send({
    organizationId,
    itemTypeId: rawMaterialItemTypeId,
    baseUomId: nosUomId,
    itemCode: code,
    itemName: '20mm Aggregate',
    isStockItem: true,
  });
  expect(response.status).toBe(201);
  return response.body.data.item.id as string;
}

async function createItemCategory(agent: ReturnType<typeof request.agent>, organizationId: string, categoryName: string) {
  const response = await agent.post('/api/v1/items/categories').send({ organizationId, categoryName });
  expect(response.status).toBe(201);
  return response.body.data.category.id as string;
}

async function createDispatchGateEntry(
  agent: ReturnType<typeof request.agent>,
  organizationId: string,
  branchId: string,
  vehicleId: string,
  overrides: Record<string, unknown> = {},
) {
  const response = await agent.post('/api/v1/gate-entries').send({ organizationId, branchId, entryType: 'DISPATCH', vehicleId, ...overrides });
  expect(response.status).toBe(201);
  return response.body.data.gateEntry as { id: string; gateEntryStatus: string; gateEntryNo: string; customerId: string | null };
}

// The register endpoint is rate-limited (5 attempts per 15 minutes, shared across this whole test
// file's single app instance) - every test below reuses one of three fixed, pre-registered
// users/organizations instead of registering a fresh one per assertion (same budget-conscious
// pattern as role-management.test.ts/vehicle.test.ts).
let primaryAgent: ReturnType<typeof request.agent>;
let primaryOrgId: string;
let secondAgent: ReturnType<typeof request.agent>;
let secondOrgId: string;
let outsiderAgent: ReturnType<typeof request.agent>;

beforeAll(async () => {
  databaseAvailable = await checkDatabaseHealth();

  if (databaseAvailable) {
    const lookups = await Promise.all([
      pool.query<{ id: string }>(`SELECT id FROM common_masters WHERE master_type = 'ORGANIZATION_TYPE' AND master_code = 'PRIVATE_LIMITED'`),
      pool.query<{ id: string }>(`SELECT id FROM common_masters WHERE master_type = 'INDUSTRY_TYPE' AND master_code = 'CRUSHER'`),
      pool.query<{ id: string }>(`SELECT id FROM common_masters WHERE master_type = 'STATE' AND master_code = 'IN-TN'`),
      pool.query<{ id: string }>(`SELECT id FROM common_masters WHERE master_type = 'ADDRESS_TYPE' AND master_code = 'REGISTERED_OFFICE'`),
      pool.query<{ id: string }>(`SELECT id FROM common_masters WHERE master_type = 'BRANCH_ENTITY_TYPE' AND master_code = 'HEAD_OFFICE'`),
      pool.query<{ id: string }>(`SELECT id FROM common_masters WHERE master_type = 'CUSTOMER_TYPE' AND master_code = 'RETAIL'`),
      pool.query<{ id: string }>(`SELECT id FROM common_masters WHERE master_type = 'SUPPLIER_TYPE' AND master_code = 'RAW_MATERIAL'`),
      pool.query<{ id: string }>(`SELECT id FROM common_masters WHERE master_type = 'ITEM_TYPE' AND master_code = 'RAW_MATERIAL'`),
      pool.query<{ id: string }>(`SELECT id FROM common_masters WHERE master_type = 'UOM' AND master_code = 'NOS'`),
    ]);

    organizationTypeId = lookups[0].rows[0].id;
    industryTypeId = lookups[1].rows[0].id;
    tnStateId = lookups[2].rows[0].id;
    registeredOfficeId = lookups[3].rows[0].id;
    headOfficeId = lookups[4].rows[0].id;
    retailCustomerTypeId = lookups[5].rows[0].id;
    rawMaterialSupplierTypeId = lookups[6].rows[0].id;
    rawMaterialItemTypeId = lookups[7].rows[0].id;
    nosUomId = lookups[8].rows[0].id;

    const primary = await registerAndLogin('primary');
    primaryAgent = primary.agent;
    primaryOrgId = await setUpOrganization(primaryAgent, 'GE-PRI');

    const second = await registerAndLogin('second');
    secondAgent = second.agent;
    secondOrgId = await setUpOrganization(secondAgent, 'GE-SEC');

    const outsider = await registerAndLogin('outsider');
    outsiderAgent = outsider.agent;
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
        await pool.query(`DELETE FROM gate_entry_audit_log WHERE gate_entry_id IN (SELECT id FROM gate_entries WHERE organization_id = ANY($1::bigint[]))`, [orgIds]);
        await pool.query(`DELETE FROM gate_entry_items WHERE gate_entry_id IN (SELECT id FROM gate_entries WHERE organization_id = ANY($1::bigint[]))`, [orgIds]);
        await pool.query(`DELETE FROM gate_entries WHERE organization_id = ANY($1::bigint[])`, [orgIds]);
        await pool.query(`DELETE FROM ref_number_settings WHERE organization_id = ANY($1::bigint[])`, [orgIds]);
        await pool.query(`DELETE FROM general_settings WHERE organization_id = ANY($1::bigint[])`, [orgIds]);
        await pool.query(`DELETE FROM items WHERE organization_id = ANY($1::bigint[])`, [orgIds]);
        await pool.query(`DELETE FROM item_categories WHERE organization_id = ANY($1::bigint[]) AND parent_category_id IS NOT NULL`, [orgIds]);
        await pool.query(`DELETE FROM item_categories WHERE organization_id = ANY($1::bigint[])`, [orgIds]);
        await pool.query(`DELETE FROM customers WHERE organization_id = ANY($1::bigint[])`, [orgIds]);
        await pool.query(`DELETE FROM vehicles WHERE organization_id = ANY($1::bigint[])`, [orgIds]);
        // transport_companies must go first - it holds the FK to the linked supplier row that
        // "transport company is also a supplier" creates underneath it.
        await pool.query(`DELETE FROM transport_companies WHERE organization_id = ANY($1::bigint[])`, [orgIds]);
        await pool.query(`DELETE FROM suppliers WHERE organization_id = ANY($1::bigint[])`, [orgIds]);
        await pool.query(`DELETE FROM branches WHERE organization_id = ANY($1::bigint[])`, [orgIds]);
      }
      await pool.query(`DELETE FROM organizations WHERE tenant_id = ANY($1::bigint[])`, [tenantIds]);
      await pool.query(`DELETE FROM tenants WHERE id = ANY($1::bigint[])`, [tenantIds]);
    }

    await pool.query(`DELETE FROM user_credentials WHERE user_id = ANY($1::bigint[])`, [testUserIds]);
    await pool.query(`DELETE FROM users WHERE id = ANY($1::bigint[])`, [testUserIds]);
  }
  await closePool();
});

describe('Vehicle Gate Entry module (requires a reachable PostgreSQL database)', () => {
  it('rejects anonymous access to every gate entry endpoint', async () => {
    if (!databaseAvailable) {
      console.warn('Skipping: no reachable PostgreSQL database for integration tests');
      return;
    }

    expect((await request(app).get('/api/v1/gate-entries')).status).toBe(401);
    expect((await request(app).get('/api/v1/gate-entries/summary')).status).toBe(401);
    expect((await request(app).post('/api/v1/gate-entries').send({})).status).toBe(401);
    expect((await request(app).get('/api/v1/gate-entries/1/view')).status).toBe(401);
    expect((await request(app).patch('/api/v1/gate-entries/1/status').send({ action: 'move-inside' })).status).toBe(401);
  });

  it('creates a Dispatch entry defaulting to WAITING with no items, lists it and views it', async () => {
    if (!databaseAvailable) return;

    const branchId = await createBranch(primaryAgent, primaryOrgId, 'GE-DISP-BR');
    const vehicleId = await createVehicle(primaryAgent, primaryOrgId, 'TN10AA1001');

    const gateEntry = await createDispatchGateEntry(primaryAgent, primaryOrgId, branchId, vehicleId);
    expect(gateEntry.gateEntryStatus).toBe('WAITING');
    expect(gateEntry.gateEntryNo).toMatch(/^GATE\//);

    const listResponse = await primaryAgent.get('/api/v1/gate-entries').query({ organizationId: primaryOrgId });
    expect(listResponse.status).toBe(200);
    expect(listResponse.body.data.items.some((item: { id: string }) => item.id === gateEntry.id)).toBe(true);

    const viewResponse = await primaryAgent.get(`/api/v1/gate-entries/${gateEntry.id}/view`);
    expect(viewResponse.status).toBe(200);
    expect(viewResponse.body.data.gateEntry.entryType).toBe('DISPATCH');
    expect(viewResponse.body.data.gateEntry.items).toEqual([]);
    expect(viewResponse.body.data.gateEntry.currencyCode).toBe('INR');

    const editResponse = await primaryAgent.get(`/api/v1/gate-entries/${gateEntry.id}/edit`);
    expect(editResponse.status).toBe(200);
    expect(editResponse.body.data.gateEntry.vehicleId).toBe(vehicleId);

    const summaryResponse = await primaryAgent.get('/api/v1/gate-entries/summary').query({ organizationId: primaryOrgId });
    expect(summaryResponse.status).toBe(200);
    expect(summaryResponse.body.data.waiting).toBeGreaterThanOrEqual(1);

    const dispatchSummary = await primaryAgent.get('/api/v1/gate-entries/summary').query({ entryType: 'DISPATCH' });
    expect(dispatchSummary.status).toBe(200);
    expect(dispatchSummary.body.data.waiting).toBeGreaterThanOrEqual(1);
    expect(dispatchSummary.body.data.insideFactory).toBe(0);
  });

  it('creates a Customer Dispatch entry with item lines, and a Raw Material entry defaulting to INSIDE_FACTORY with a supplier', async () => {
    if (!databaseAvailable) return;

    const branchId = await createBranch(primaryAgent, primaryOrgId, 'GE-PARTY-BR');
    const vehicleId = await createVehicle(primaryAgent, primaryOrgId, 'TN11BB2002');
    const customerId = await createCustomer(primaryAgent, primaryOrgId, 'GE-CUS-01');
    const supplierId = await createSupplier(primaryAgent, primaryOrgId, 'GE-SUP-01');
    const itemId = await createItem(primaryAgent, primaryOrgId, 'GE-ITM-01');
    const itemCategoryId = await createItemCategory(primaryAgent, primaryOrgId, 'GE Test Category');

    const dispatchEntry = await createDispatchGateEntry(primaryAgent, primaryOrgId, branchId, vehicleId, {
      dispatchType: 'CUSTOMER_DISPATCH',
      customerId,
      itemCategoryId,
      items: [{ itemId, quantity: 10, uomId: nosUomId }],
    });
    expect(dispatchEntry.customerId).toBe(customerId);

    const dispatchView = await primaryAgent.get(`/api/v1/gate-entries/${dispatchEntry.id}/view`);
    expect(dispatchView.body.data.gateEntry.items).toHaveLength(1);
    expect(dispatchView.body.data.gateEntry.items[0].itemId).toBe(itemId);
    expect(Number(dispatchView.body.data.gateEntry.items[0].quantity)).toBe(10);
    expect(dispatchView.body.data.gateEntry.itemCategoryId).toBe(itemCategoryId);
    expect(dispatchView.body.data.gateEntry.itemCategoryName).toBe('GE Test Category');

    const dispatchEdit = await primaryAgent.get(`/api/v1/gate-entries/${dispatchEntry.id}/edit`);
    expect(dispatchEdit.body.data.gateEntry.itemCategoryId).toBe(itemCategoryId);

    const rawMaterialResponse = await primaryAgent.post('/api/v1/gate-entries').send({
      organizationId: primaryOrgId,
      branchId,
      entryType: 'RAW_MATERIAL',
      vehicleId,
      supplierId,
    });
    expect(rawMaterialResponse.status).toBe(201);
    const rawMaterialEntry = rawMaterialResponse.body.data.gateEntry;
    expect(rawMaterialEntry.gateEntryStatus).toBe('INSIDE_FACTORY');
    expect(rawMaterialEntry.supplierId).toBe(supplierId);
  });

  it('rejects a Raw Material entry with no supplier, item lines on a Raw Material entry, and a Customer Dispatch with no customer', async () => {
    if (!databaseAvailable) return;

    const branchId = await createBranch(primaryAgent, primaryOrgId, 'GE-REQD-BR');
    const vehicleId = await createVehicle(primaryAgent, primaryOrgId, 'TN12CC3003');
    const supplierId = await createSupplier(primaryAgent, primaryOrgId, 'GE-REQD-SUP');
    const itemId = await createItem(primaryAgent, primaryOrgId, 'GE-REQD-ITM');

    const missingSupplier = await primaryAgent.post('/api/v1/gate-entries').send({ organizationId: primaryOrgId, branchId, entryType: 'RAW_MATERIAL', vehicleId });
    expect(missingSupplier.status).toBe(422);
    expect(missingSupplier.body.errors).toEqual(expect.arrayContaining([expect.objectContaining({ field: 'supplierId' })]));

    // Item lines are also allowed on a Raw Material entry (e.g. the materials being received).
    const itemsOnRawMaterial = await primaryAgent.post('/api/v1/gate-entries').send({
      organizationId: primaryOrgId,
      branchId,
      entryType: 'RAW_MATERIAL',
      vehicleId,
      supplierId,
      items: [{ itemId, quantity: 5 }],
    });
    expect(itemsOnRawMaterial.status).toBe(201);
    expect(itemsOnRawMaterial.body.data.gateEntry.id).toBeDefined();

    const missingCustomer = await primaryAgent.post('/api/v1/gate-entries').send({
      organizationId: primaryOrgId,
      branchId,
      entryType: 'DISPATCH',
      vehicleId,
      dispatchType: 'CUSTOMER_DISPATCH',
    });
    expect(missingCustomer.status).toBe(422);
    expect(missingCustomer.body.errors).toEqual(expect.arrayContaining([expect.objectContaining({ field: 'customerId' })]));
  });

  it('rejects a vehicle/customer/supplier/item/transport company that belongs to another organization', async () => {
    if (!databaseAvailable) return;

    const branchId = await createBranch(primaryAgent, primaryOrgId, 'GE-CROSS-BR');
    const vehicleId = await createVehicle(primaryAgent, primaryOrgId, 'TN13DD4004');

    const otherVehicleId = await createVehicle(secondAgent, secondOrgId, 'TN14EE5005');
    const otherCustomerId = await createCustomer(secondAgent, secondOrgId, 'GE-CROSS-CUS');
    const otherSupplierId = await createSupplier(secondAgent, secondOrgId, 'GE-CROSS-SUP');
    const otherItemId = await createItem(secondAgent, secondOrgId, 'GE-CROSS-ITM');
    const otherTransportCompanyId = await createTransportCompany(secondAgent, secondOrgId, 'GE-CROSS-TCO');

    const crossVehicle = await primaryAgent.post('/api/v1/gate-entries').send({ organizationId: primaryOrgId, branchId, entryType: 'DISPATCH', vehicleId: otherVehicleId });
    expect(crossVehicle.status).toBe(422);
    expect(crossVehicle.body.errors).toEqual(expect.arrayContaining([expect.objectContaining({ field: 'vehicleId' })]));

    const crossTransportCompany = await primaryAgent
      .post('/api/v1/gate-entries')
      .send({ organizationId: primaryOrgId, branchId, entryType: 'DISPATCH', vehicleId, transportCompanyId: otherTransportCompanyId });
    expect(crossTransportCompany.status).toBe(422);
    expect(crossTransportCompany.body.errors).toEqual(expect.arrayContaining([expect.objectContaining({ field: 'transportCompanyId' })]));

    const crossCustomer = await primaryAgent.post('/api/v1/gate-entries').send({
      organizationId: primaryOrgId,
      branchId,
      entryType: 'DISPATCH',
      vehicleId,
      dispatchType: 'CUSTOMER_DISPATCH',
      customerId: otherCustomerId,
    });
    expect(crossCustomer.status).toBe(422);
    expect(crossCustomer.body.errors).toEqual(expect.arrayContaining([expect.objectContaining({ field: 'customerId' })]));

    const crossSupplier = await primaryAgent
      .post('/api/v1/gate-entries')
      .send({ organizationId: primaryOrgId, branchId, entryType: 'RAW_MATERIAL', vehicleId, supplierId: otherSupplierId });
    expect(crossSupplier.status).toBe(422);
    expect(crossSupplier.body.errors).toEqual(expect.arrayContaining([expect.objectContaining({ field: 'supplierId' })]));

    const crossItem = await primaryAgent.post('/api/v1/gate-entries').send({
      organizationId: primaryOrgId,
      branchId,
      entryType: 'DISPATCH',
      vehicleId,
      items: [{ itemId: otherItemId, quantity: 1 }],
    });
    expect(crossItem.status).toBe(422);
    expect(crossItem.body.errors).toEqual(expect.arrayContaining([expect.objectContaining({ field: 'items' })]));
  });

  it('rejects a client-supplied gate entry number that is already in use for the organization', async () => {
    if (!databaseAvailable) return;

    const branchId = await createBranch(primaryAgent, primaryOrgId, 'GE-DUP-BR');
    const vehicleId = await createVehicle(primaryAgent, primaryOrgId, 'TN15FF6006');

    await createDispatchGateEntry(primaryAgent, primaryOrgId, branchId, vehicleId, { gateEntryNo: 'MANUAL-001' });

    const duplicate = await primaryAgent
      .post('/api/v1/gate-entries')
      .send({ organizationId: primaryOrgId, branchId, entryType: 'DISPATCH', vehicleId, gateEntryNo: 'MANUAL-001' });
    expect(duplicate.status).toBe(409);
  });

  it('walks the full lifecycle WAITING -> INSIDE_FACTORY -> LOADING -> COMPLETED -> EXITED, rejects out-of-sequence actions, and blocks edits once EXITED', async () => {
    if (!databaseAvailable) return;

    const branchId = await createBranch(primaryAgent, primaryOrgId, 'GE-LIFE-BR');
    const vehicleId = await createVehicle(primaryAgent, primaryOrgId, 'TN16GG7007');

    const gateEntry = await createDispatchGateEntry(primaryAgent, primaryOrgId, branchId, vehicleId);
    const gateEntryId = gateEntry.id;

    const outOfSequence = await primaryAgent.patch(`/api/v1/gate-entries/${gateEntryId}/status`).send({ action: 'start-loading' });
    expect(outOfSequence.status).toBe(422);

    const moveInside = await primaryAgent.patch(`/api/v1/gate-entries/${gateEntryId}/status`).send({ action: 'move-inside' });
    expect(moveInside.status).toBe(200);
    expect(moveInside.body.data.gateEntry.gateEntryStatus).toBe('INSIDE_FACTORY');

    const startLoading = await primaryAgent.patch(`/api/v1/gate-entries/${gateEntryId}/status`).send({ action: 'start-loading' });
    expect(startLoading.status).toBe(200);
    expect(startLoading.body.data.gateEntry.gateEntryStatus).toBe('LOADING');

    const complete = await primaryAgent.patch(`/api/v1/gate-entries/${gateEntryId}/status`).send({ action: 'complete' });
    expect(complete.status).toBe(200);
    expect(complete.body.data.gateEntry.gateEntryStatus).toBe('COMPLETED');

    const exit = await primaryAgent.patch(`/api/v1/gate-entries/${gateEntryId}/status`).send({ action: 'exit', remarks: 'Gate closed' });
    expect(exit.status).toBe(200);
    expect(exit.body.data.gateEntry.gateEntryStatus).toBe('EXITED');

    const reExit = await primaryAgent.patch(`/api/v1/gate-entries/${gateEntryId}/status`).send({ action: 'exit' });
    expect(reExit.status).toBe(422);

    const blockedEdit = await primaryAgent
      .put(`/api/v1/gate-entries/${gateEntryId}`)
      .send({ organizationId: primaryOrgId, branchId, entryType: 'DISPATCH', vehicleId, remarks: 'Too late' });
    expect(blockedEdit.status).toBe(422);

    const viewResponse = await primaryAgent.get(`/api/v1/gate-entries/${gateEntryId}/view`);
    expect(viewResponse.body.data.gateEntry.auditHistory.map((entry: { action: string }) => entry.action)).toEqual([
      'CREATED',
      'MOVE_INSIDE',
      'START_LOADING',
      'COMPLETE',
      'EXIT',
    ]);
  });

  it('edits an editable (non-EXITED) gate entry, and rejects changing its organizationId or entryType', async () => {
    if (!databaseAvailable) return;

    const branchId = await createBranch(primaryAgent, primaryOrgId, 'GE-EDIT-BR');
    const vehicleId = await createVehicle(primaryAgent, primaryOrgId, 'TN17HH8008');

    const gateEntry = await createDispatchGateEntry(primaryAgent, primaryOrgId, branchId, vehicleId);
    const gateEntryId = gateEntry.id;

    const changeOrg = await primaryAgent
      .put(`/api/v1/gate-entries/${gateEntryId}`)
      .send({ organizationId: secondOrgId, branchId, entryType: 'DISPATCH', vehicleId });
    expect(changeOrg.status).toBe(404);

    const changeEntryType = await primaryAgent
      .put(`/api/v1/gate-entries/${gateEntryId}`)
      .send({ organizationId: primaryOrgId, branchId, entryType: 'RAW_MATERIAL', vehicleId, supplierId: '1' });
    expect(changeEntryType.status).toBe(422);
    expect(changeEntryType.body.errors).toEqual(expect.arrayContaining([expect.objectContaining({ field: 'entryType' })]));

    const validEdit = await primaryAgent.put(`/api/v1/gate-entries/${gateEntryId}`).send({
      organizationId: primaryOrgId,
      branchId,
      entryType: 'DISPATCH',
      vehicleId,
      securityOfficer: 'S. Murugan',
      remarks: 'Updated remarks',
    });
    expect(validEdit.status).toBe(200);
    expect(validEdit.body.data.gateEntry.id).toBe(gateEntryId);

    const editDetail = await primaryAgent.get(`/api/v1/gate-entries/${gateEntryId}/edit`);
    expect(editDetail.body.data.gateEntry.securityOfficer).toBe('S. Murugan');
  });

  it('rejects creating or viewing a gate entry under an organization the user does not belong to', async () => {
    if (!databaseAvailable) return;

    const branchId = await createBranch(primaryAgent, primaryOrgId, 'GE-OWNER-BR');
    const vehicleId = await createVehicle(primaryAgent, primaryOrgId, 'TN18II9009');
    const gateEntry = await createDispatchGateEntry(primaryAgent, primaryOrgId, branchId, vehicleId);

    const createAttempt = await outsiderAgent.post('/api/v1/gate-entries').send({ organizationId: primaryOrgId, branchId, entryType: 'DISPATCH', vehicleId });
    expect(createAttempt.status).toBe(404);

    const viewAttempt = await outsiderAgent.get(`/api/v1/gate-entries/${gateEntry.id}/view`);
    expect(viewAttempt.status).toBe(404);
  });
});
