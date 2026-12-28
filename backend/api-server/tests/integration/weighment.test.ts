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
let rawMaterialSupplierTypeId = '';
let weighbridgeMasterId = '';

const testUserIds: string[] = [];

async function registerAndLogin(suffix: string) {
  const agent = request.agent(app);
  const email = `weighment-${suffix}-${randomUUID().slice(0, 8)}@erp-platform.local`;
  const password = 'CorrectHorseBattery1!';

  const registerResponse = await agent.post('/api/v1/auth/register').send({
    username: `wt${suffix}${randomUUID().slice(0, 6)}`,
    fullName: `Weighment Test ${suffix}`,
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
    organizationName: 'Rock Solid Weighment Pvt Ltd',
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
    businessEmail: 'contact@rocksolidweighment.example',
    mobileNumber: '+919876500088',
    addresses: [
      {
        addressTypeId: registeredOfficeId,
        addressLine1: 'Plot 14, Industrial Estate',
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
      { addressLine1: 'No. 1, Mount Road', countryCode: 'IN', stateId: tnStateId, city: 'Chennai', postalCode: '600002' },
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

async function createDispatchGateEntry(agent: ReturnType<typeof request.agent>, organizationId: string, branchId: string, vehicleId: string) {
  const response = await agent.post('/api/v1/gate-entries').send({ organizationId, branchId, entryType: 'DISPATCH', vehicleId });
  expect(response.status).toBe(201);
  return response.body.data.gateEntry as { id: string; gateEntryNo: string; gateEntryStatus: string };
}

async function createRawMaterialGateEntry(
  agent: ReturnType<typeof request.agent>,
  organizationId: string,
  branchId: string,
  vehicleId: string,
  supplierId: string,
) {
  const response = await agent.post('/api/v1/gate-entries').send({ organizationId, branchId, entryType: 'RAW_MATERIAL', vehicleId, supplierId });
  expect(response.status).toBe(201);
  return response.body.data.gateEntry as { id: string; gateEntryNo: string; gateEntryStatus: string };
}

let primaryAgent: ReturnType<typeof request.agent>;
let primaryOrgId: string;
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
      pool.query<{ id: string }>(`SELECT id FROM common_masters WHERE master_type = 'SUPPLIER_TYPE' AND master_code = 'RAW_MATERIAL'`),
      pool.query<{ id: string }>(`SELECT id FROM common_masters WHERE master_type = 'WEIGHBRIDGE' AND master_code = 'WEIGHBRIDGE_1'`),
    ]);

    organizationTypeId = lookups[0].rows[0].id;
    industryTypeId = lookups[1].rows[0].id;
    tnStateId = lookups[2].rows[0].id;
    registeredOfficeId = lookups[3].rows[0].id;
    headOfficeId = lookups[4].rows[0].id;
    rawMaterialSupplierTypeId = lookups[5].rows[0].id;
    weighbridgeMasterId = lookups[6].rows[0].id;

    const primary = await registerAndLogin('primary');
    primaryAgent = primary.agent;
    primaryOrgId = await setUpOrganization(primaryAgent, 'WT-PRI');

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
        await pool.query(
          `DELETE FROM second_weighments WHERE gate_entry_id IN (SELECT id FROM gate_entries WHERE organization_id = ANY($1::bigint[]))`,
          [orgIds],
        );
        await pool.query(
          `DELETE FROM first_weighments WHERE gate_entry_id IN (SELECT id FROM gate_entries WHERE organization_id = ANY($1::bigint[]))`,
          [orgIds],
        );
        await pool.query(`DELETE FROM gate_entry_audit_log WHERE gate_entry_id IN (SELECT id FROM gate_entries WHERE organization_id = ANY($1::bigint[]))`, [orgIds]);
        await pool.query(`DELETE FROM gate_entry_items WHERE gate_entry_id IN (SELECT id FROM gate_entries WHERE organization_id = ANY($1::bigint[]))`, [orgIds]);
        await pool.query(`DELETE FROM gate_entries WHERE organization_id = ANY($1::bigint[])`, [orgIds]);
        await pool.query(`DELETE FROM ref_number_settings WHERE organization_id = ANY($1::bigint[])`, [orgIds]);
        await pool.query(`DELETE FROM general_settings WHERE organization_id = ANY($1::bigint[])`, [orgIds]);
        await pool.query(`DELETE FROM vehicles WHERE organization_id = ANY($1::bigint[])`, [orgIds]);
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

describe('First Weighment module (requires a reachable PostgreSQL database)', () => {
  it('rejects anonymous access to every first weighment endpoint', async () => {
    if (!databaseAvailable) {
      console.warn('Skipping: no reachable PostgreSQL database for integration tests');
      return;
    }

    expect((await request(app).get('/api/v1/first-weighments/eligible-gate-entries')).status).toBe(401);
    expect((await request(app).post('/api/v1/first-weighments').send({})).status).toBe(401);
  });

  it('records a first weighment for a Dispatch entry (tare required), auto-advancing WAITING to INSIDE_FACTORY', async () => {
    if (!databaseAvailable) return;

    const branchId = await createBranch(primaryAgent, primaryOrgId, 'WT-DISP-BR');
    const vehicleId = await createVehicle(primaryAgent, primaryOrgId, 'TN20AA1001');
    const gateEntry = await createDispatchGateEntry(primaryAgent, primaryOrgId, branchId, vehicleId);
    expect(gateEntry.gateEntryStatus).toBe('WAITING');

    const eligibleBefore = await primaryAgent.get('/api/v1/first-weighments/eligible-gate-entries').query({ entryType: 'DISPATCH' });
    expect(eligibleBefore.status).toBe(200);
    expect(eligibleBefore.body.data.items.some((entry: { id: string }) => entry.id === gateEntry.id)).toBe(true);

    const missingTare = await primaryAgent.post('/api/v1/first-weighments').send({ gateEntryId: gateEntry.id, weighbridgeId: weighbridgeMasterId });
    expect(missingTare.status).toBe(422);
    expect(missingTare.body.errors).toEqual(expect.arrayContaining([expect.objectContaining({ field: 'tareWeight' })]));

    const created = await primaryAgent.post('/api/v1/first-weighments').send({
      gateEntryId: gateEntry.id,
      weighbridgeId: weighbridgeMasterId,
      tareWeight: 8200,
      operator: 'R. Murthy',
    });
    expect(created.status).toBe(201);
    expect(created.body.data.firstWeighment.weighmentNo).toMatch(/^FWT\//);
    expect(created.body.data.firstWeighment.tareWeight).toBe(8200);
    expect(created.body.data.firstWeighment.weighbridgeId).toBe(weighbridgeMasterId);

    const auditRows = await pool.query<{ action: string; performed_by: string; remarks: string | null }>(
      `SELECT action, performed_by, remarks FROM first_weighment_audit_log WHERE first_weighment_id = $1`,
      [created.body.data.firstWeighment.id],
    );
    expect(auditRows.rows).toEqual([expect.objectContaining({ action: 'CREATED' })]);

    const viewResponse = await primaryAgent.get(`/api/v1/gate-entries/${gateEntry.id}/view`);
    expect(viewResponse.body.data.gateEntry.gateEntryStatus).toBe('INSIDE_FACTORY');

    const eligibleAfter = await primaryAgent.get('/api/v1/first-weighments/eligible-gate-entries').query({ entryType: 'DISPATCH' });
    expect(eligibleAfter.body.data.items.some((entry: { id: string }) => entry.id === gateEntry.id)).toBe(false);

    const duplicate = await primaryAgent.post('/api/v1/first-weighments').send({ gateEntryId: gateEntry.id, tareWeight: 8300 });
    expect(duplicate.status).toBe(409);
  });

  it('records a first weighment for a Raw Material entry (gross required), already INSIDE_FACTORY so no status change', async () => {
    if (!databaseAvailable) return;

    const branchId = await createBranch(primaryAgent, primaryOrgId, 'WT-RM-BR');
    const vehicleId = await createVehicle(primaryAgent, primaryOrgId, 'TN21BB2002');
    const supplierId = await createSupplier(primaryAgent, primaryOrgId, 'WT-SUP-01');
    const gateEntry = await createRawMaterialGateEntry(primaryAgent, primaryOrgId, branchId, vehicleId, supplierId);
    expect(gateEntry.gateEntryStatus).toBe('INSIDE_FACTORY');

    const missingGross = await primaryAgent.post('/api/v1/first-weighments').send({ gateEntryId: gateEntry.id });
    expect(missingGross.status).toBe(422);
    expect(missingGross.body.errors).toEqual(expect.arrayContaining([expect.objectContaining({ field: 'grossWeight' })]));

    const missingSlipWeight = await primaryAgent.post('/api/v1/first-weighments').send({ gateEntryId: gateEntry.id, grossWeight: 15000 });
    expect(missingSlipWeight.status).toBe(422);
    expect(missingSlipWeight.body.errors).toEqual(expect.arrayContaining([expect.objectContaining({ field: 'supplierSlipNetWeight' })]));

    const created = await primaryAgent
      .post('/api/v1/first-weighments')
      .send({ gateEntryId: gateEntry.id, grossWeight: 15000, supplierSlipNetWeight: 14800 });
    expect(created.status).toBe(201);
    expect(created.body.data.firstWeighment.grossWeight).toBe(15000);

    const viewResponse = await primaryAgent.get(`/api/v1/gate-entries/${gateEntry.id}/view`);
    expect(viewResponse.body.data.gateEntry.gateEntryStatus).toBe('INSIDE_FACTORY');
  });

  it('rejects a first weighment for a vehicle that has already exited, and for an organization the user does not belong to', async () => {
    if (!databaseAvailable) return;

    const branchId = await createBranch(primaryAgent, primaryOrgId, 'WT-EXIT-BR');
    const vehicleId = await createVehicle(primaryAgent, primaryOrgId, 'TN22CC3003');
    const gateEntry = await createDispatchGateEntry(primaryAgent, primaryOrgId, branchId, vehicleId);

    await primaryAgent.patch(`/api/v1/gate-entries/${gateEntry.id}/status`).send({ action: 'move-inside' });
    await primaryAgent.patch(`/api/v1/gate-entries/${gateEntry.id}/status`).send({ action: 'start-loading' });
    await primaryAgent.patch(`/api/v1/gate-entries/${gateEntry.id}/status`).send({ action: 'complete' });
    await primaryAgent.patch(`/api/v1/gate-entries/${gateEntry.id}/status`).send({ action: 'exit' });

    const afterExit = await primaryAgent.post('/api/v1/first-weighments').send({ gateEntryId: gateEntry.id, tareWeight: 8000 });
    expect(afterExit.status).toBe(422);

    const outsiderAttempt = await outsiderAgent.post('/api/v1/first-weighments').send({ gateEntryId: gateEntry.id, tareWeight: 8000 });
    expect(outsiderAttempt.status).toBe(404);
  });

  it('lists completed first weighments with summary counts, filterable by search and paginated', async () => {
    if (!databaseAvailable) return;

    const branchId = await createBranch(primaryAgent, primaryOrgId, 'WT-LIST-BR');
    const vehicleId = await createVehicle(primaryAgent, primaryOrgId, 'TN26GG7007');
    const gateEntry = await createDispatchGateEntry(primaryAgent, primaryOrgId, branchId, vehicleId);

    const summaryBefore = await primaryAgent.get('/api/v1/first-weighments/summary').query({ entryType: 'DISPATCH' });
    expect(summaryBefore.status).toBe(200);
    const pendingBefore: number = summaryBefore.body.data.pendingCount;

    await primaryAgent.post('/api/v1/first-weighments').send({ gateEntryId: gateEntry.id, tareWeight: 9000 });

    const summaryAfter = await primaryAgent.get('/api/v1/first-weighments/summary').query({ entryType: 'DISPATCH' });
    expect(summaryAfter.status).toBe(200);
    expect(summaryAfter.body.data.pendingCount).toBe(pendingBefore - 1);
    expect(summaryAfter.body.data.todayCount).toBeGreaterThanOrEqual(1);
    expect(summaryAfter.body.data.completedCount).toBeGreaterThanOrEqual(1);

    const completedList = await primaryAgent.get('/api/v1/first-weighments').query({ search: gateEntry.gateEntryNo, page: 1, pageSize: 20 });
    expect(completedList.status).toBe(200);
    expect(completedList.body.data.totalCount).toBe(1);
    expect(completedList.body.data.items[0].gateEntryId).toBe(gateEntry.id);
    expect(completedList.body.data.items[0].tareWeight).toBe(9000);

    const noMatch = await primaryAgent.get('/api/v1/first-weighments').query({ search: 'NO-SUCH-GATE-ENTRY-XYZ' });
    expect(noMatch.status).toBe(200);
    expect(noMatch.body.data.totalCount).toBe(0);
  });

  it('gets the full detail of a recorded first weighment and lets it be edited', async () => {
    if (!databaseAvailable) return;

    const branchId = await createBranch(primaryAgent, primaryOrgId, 'WT-VIEW-BR');
    const vehicleId = await createVehicle(primaryAgent, primaryOrgId, 'TN28II9009');
    const supplierId = await createSupplier(primaryAgent, primaryOrgId, 'WT-VIEW-SUP');
    const gateEntry = await createRawMaterialGateEntry(primaryAgent, primaryOrgId, branchId, vehicleId, supplierId);

    const created = await primaryAgent.post('/api/v1/first-weighments').send({
      gateEntryId: gateEntry.id,
      grossWeight: 15000,
      supplierSlipNetWeight: 14800,
      weighbridgeId: weighbridgeMasterId,
      operator: 'R. Murthy',
    });
    expect(created.status).toBe(201);
    const firstWeighmentId: string = created.body.data.firstWeighment.id;

    const unauthenticated = await request(app).get(`/api/v1/first-weighments/${firstWeighmentId}`);
    expect(unauthenticated.status).toBe(401);

    const outsiderView = await outsiderAgent.get(`/api/v1/first-weighments/${firstWeighmentId}`);
    expect(outsiderView.status).toBe(404);

    const detail = await primaryAgent.get(`/api/v1/first-weighments/${firstWeighmentId}`);
    expect(detail.status).toBe(200);
    expect(detail.body.data.firstWeighment).toEqual(
      expect.objectContaining({
        id: firstWeighmentId,
        gateEntryId: gateEntry.id,
        gateEntryNo: gateEntry.gateEntryNo,
        entryType: 'RAW_MATERIAL',
        vehicleNo: 'TN28II9009',
        supplierName: 'Southern Stone Suppliers',
        grossWeight: 15000,
        weighbridgeName: 'Weighbridge-1',
        organizationName: 'Rock Solid Weighment Pvt Ltd',
      }),
    );

    const outsiderEdit = await outsiderAgent.put(`/api/v1/first-weighments/${firstWeighmentId}`).send({ grossWeight: 15500 });
    expect(outsiderEdit.status).toBe(404);

    const updated = await primaryAgent.put(`/api/v1/first-weighments/${firstWeighmentId}`).send({
      grossWeight: 15500,
      supplierSlipNetWeight: 15300,
      operator: 'S. Kannan',
      remarks: 'Corrected after re-check',
    });
    expect(updated.status).toBe(200);
    expect(updated.body.data.firstWeighment.grossWeight).toBe(15500);
    expect(updated.body.data.firstWeighment.operator).toBe('S. Kannan');

    const auditRows = await pool.query<{ action: string }>(`SELECT action FROM first_weighment_audit_log WHERE first_weighment_id = $1 ORDER BY id`, [
      firstWeighmentId,
    ]);
    expect(auditRows.rows.map((row) => row.action)).toEqual(['CREATED', 'UPDATED']);

    const notFound = await primaryAgent.get('/api/v1/first-weighments/999999999');
    expect(notFound.status).toBe(404);
  });
});

describe('Second Weighment module (requires a reachable PostgreSQL database)', () => {
  it('rejects anonymous access to every second weighment endpoint', async () => {
    if (!databaseAvailable) return;

    expect((await request(app).get('/api/v1/second-weighments/eligible-gate-entries')).status).toBe(401);
    expect((await request(app).post('/api/v1/second-weighments').send({})).status).toBe(401);
  });

  it('rejects a second weighment when no first weighment has been recorded yet', async () => {
    if (!databaseAvailable) return;

    const branchId = await createBranch(primaryAgent, primaryOrgId, 'WT2-NOFW-BR');
    const vehicleId = await createVehicle(primaryAgent, primaryOrgId, 'TN23DD4004');
    const gateEntry = await createDispatchGateEntry(primaryAgent, primaryOrgId, branchId, vehicleId);

    const response = await primaryAgent.post('/api/v1/second-weighments').send({ gateEntryId: gateEntry.id, grossWeight: 18000 });
    expect(response.status).toBe(422);
  });

  it('computes the net weight server-side for a Dispatch entry (tare from first weighment, gross captured now)', async () => {
    if (!databaseAvailable) return;

    const branchId = await createBranch(primaryAgent, primaryOrgId, 'WT2-DISP-BR');
    const vehicleId = await createVehicle(primaryAgent, primaryOrgId, 'TN24EE5005');
    const gateEntry = await createDispatchGateEntry(primaryAgent, primaryOrgId, branchId, vehicleId);

    await primaryAgent.post('/api/v1/first-weighments').send({ gateEntryId: gateEntry.id, tareWeight: 8200 });

    const eligibleBefore = await primaryAgent.get('/api/v1/second-weighments/eligible-gate-entries').query({ entryType: 'DISPATCH' });
    expect(eligibleBefore.body.data.items.some((entry: { id: string }) => entry.id === gateEntry.id)).toBe(true);

    const missingGross = await primaryAgent.post('/api/v1/second-weighments').send({ gateEntryId: gateEntry.id });
    expect(missingGross.status).toBe(422);
    expect(missingGross.body.errors).toEqual(expect.arrayContaining([expect.objectContaining({ field: 'grossWeight' })]));

    const created = await primaryAgent.post('/api/v1/second-weighments').send({ gateEntryId: gateEntry.id, grossWeight: 20500, operator: 'K. Balan' });
    expect(created.status).toBe(201);
    expect(created.body.data.secondWeighment.weighmentNo).toMatch(/^SWT\//);
    expect(created.body.data.secondWeighment.tareWeight).toBe(null);
    expect(created.body.data.secondWeighment.grossWeight).toBe(20500);
    expect(created.body.data.secondWeighment.netWeight).toBe(12300);
    expect(created.body.data.secondWeighment.toleranceExceeded).toBe(false);
    expect(created.body.data.secondWeighment.approvalStatus).toBe('NOT_REQUIRED');

    const auditRows = await pool.query<{ action: string; performed_by: string; remarks: string | null }>(
      `SELECT action, performed_by, remarks FROM second_weighment_audit_log WHERE second_weighment_id = $1`,
      [created.body.data.secondWeighment.id],
    );
    expect(auditRows.rows).toEqual([expect.objectContaining({ action: 'CREATED' })]);

    const eligibleAfter = await primaryAgent.get('/api/v1/second-weighments/eligible-gate-entries').query({ entryType: 'DISPATCH' });
    expect(eligibleAfter.body.data.items.some((entry: { id: string }) => entry.id === gateEntry.id)).toBe(false);

    const duplicate = await primaryAgent.post('/api/v1/second-weighments').send({ gateEntryId: gateEntry.id, grossWeight: 20600 });
    expect(duplicate.status).toBe(409);
  });

  it('computes the net weight server-side for a Raw Material entry (gross from first weighment, tare captured now) and rejects tare exceeding gross', async () => {
    if (!databaseAvailable) return;

    const branchId = await createBranch(primaryAgent, primaryOrgId, 'WT2-RM-BR');
    const vehicleId = await createVehicle(primaryAgent, primaryOrgId, 'TN25FF6006');
    const supplierId = await createSupplier(primaryAgent, primaryOrgId, 'WT2-SUP-01');
    const gateEntry = await createRawMaterialGateEntry(primaryAgent, primaryOrgId, branchId, vehicleId, supplierId);

    await primaryAgent.post('/api/v1/first-weighments').send({ gateEntryId: gateEntry.id, grossWeight: 15000, supplierSlipNetWeight: 14800 });

    const tareExceedsGross = await primaryAgent.post('/api/v1/second-weighments').send({ gateEntryId: gateEntry.id, tareWeight: 16000 });
    expect(tareExceedsGross.status).toBe(422);

    const created = await primaryAgent.post('/api/v1/second-weighments').send({ gateEntryId: gateEntry.id, tareWeight: 8100 });
    expect(created.status).toBe(201);
    expect(created.body.data.secondWeighment.grossWeight).toBe(null);
    expect(created.body.data.secondWeighment.tareWeight).toBe(8100);
    expect(created.body.data.secondWeighment.netWeight).toBe(6900);
  });

  it('lists completed second weighments with summary counts, filterable by search and paginated', async () => {
    if (!databaseAvailable) return;

    const branchId = await createBranch(primaryAgent, primaryOrgId, 'WT2-LIST-BR');
    const vehicleId = await createVehicle(primaryAgent, primaryOrgId, 'TN27HH8008');
    const gateEntry = await createDispatchGateEntry(primaryAgent, primaryOrgId, branchId, vehicleId);
    await primaryAgent.post('/api/v1/first-weighments').send({ gateEntryId: gateEntry.id, tareWeight: 8200 });

    const summaryBefore = await primaryAgent.get('/api/v1/second-weighments/summary').query({ entryType: 'DISPATCH' });
    expect(summaryBefore.status).toBe(200);
    const pendingBefore: number = summaryBefore.body.data.pendingCount;

    await primaryAgent.post('/api/v1/second-weighments').send({ gateEntryId: gateEntry.id, grossWeight: 20000 });

    const summaryAfter = await primaryAgent.get('/api/v1/second-weighments/summary').query({ entryType: 'DISPATCH' });
    expect(summaryAfter.status).toBe(200);
    expect(summaryAfter.body.data.pendingCount).toBe(pendingBefore - 1);
    expect(summaryAfter.body.data.todayCount).toBeGreaterThanOrEqual(1);
    expect(summaryAfter.body.data.completedCount).toBeGreaterThanOrEqual(1);
    expect(summaryAfter.body.data.todayNetWeightSum).toBeGreaterThanOrEqual(11800);

    const completedList = await primaryAgent.get('/api/v1/second-weighments').query({ search: gateEntry.gateEntryNo, page: 1, pageSize: 20 });
    expect(completedList.status).toBe(200);
    expect(completedList.body.data.totalCount).toBe(1);
    expect(completedList.body.data.items[0].gateEntryId).toBe(gateEntry.id);
    expect(completedList.body.data.items[0].netWeight).toBe(11800);

    const noMatch = await primaryAgent.get('/api/v1/second-weighments').query({ search: 'NO-SUCH-GATE-ENTRY-XYZ' });
    expect(noMatch.status).toBe(200);
    expect(noMatch.body.data.totalCount).toBe(0);
  });

  it('gets the full detail of a recorded second weighment, lets it be edited, and recomputes the net weight', async () => {
    if (!databaseAvailable) return;

    const branchId = await createBranch(primaryAgent, primaryOrgId, 'WT2-VIEW-BR');
    const vehicleId = await createVehicle(primaryAgent, primaryOrgId, 'TN29JJ0010');
    const gateEntry = await createDispatchGateEntry(primaryAgent, primaryOrgId, branchId, vehicleId);
    await primaryAgent.post('/api/v1/first-weighments').send({ gateEntryId: gateEntry.id, tareWeight: 8200 });

    const created = await primaryAgent.post('/api/v1/second-weighments').send({ gateEntryId: gateEntry.id, grossWeight: 20500, operator: 'K. Balan' });
    expect(created.status).toBe(201);
    const secondWeighmentId: string = created.body.data.secondWeighment.id;

    const unauthenticated = await request(app).get(`/api/v1/second-weighments/${secondWeighmentId}`);
    expect(unauthenticated.status).toBe(401);

    const outsiderView = await outsiderAgent.get(`/api/v1/second-weighments/${secondWeighmentId}`);
    expect(outsiderView.status).toBe(404);

    const detail = await primaryAgent.get(`/api/v1/second-weighments/${secondWeighmentId}`);
    expect(detail.status).toBe(200);
    expect(detail.body.data.secondWeighment).toEqual(
      expect.objectContaining({
        id: secondWeighmentId,
        gateEntryId: gateEntry.id,
        entryType: 'DISPATCH',
        vehicleNo: 'TN29JJ0010',
        grossWeight: 20500,
        netWeight: 12300,
        organizationName: 'Rock Solid Weighment Pvt Ltd',
      }),
    );

    const outsiderEdit = await outsiderAgent.put(`/api/v1/second-weighments/${secondWeighmentId}`).send({ grossWeight: 21000 });
    expect(outsiderEdit.status).toBe(404);

    const updated = await primaryAgent.put(`/api/v1/second-weighments/${secondWeighmentId}`).send({ grossWeight: 21000, operator: 'M. Devi' });
    expect(updated.status).toBe(200);
    expect(updated.body.data.secondWeighment.grossWeight).toBe(21000);
    expect(updated.body.data.secondWeighment.netWeight).toBe(12800);
    expect(updated.body.data.secondWeighment.operator).toBe('M. Devi');

    const auditRows = await pool.query<{ action: string }>(`SELECT action FROM second_weighment_audit_log WHERE second_weighment_id = $1 ORDER BY id`, [
      secondWeighmentId,
    ]);
    expect(auditRows.rows.map((row) => row.action)).toEqual(['CREATED', 'UPDATED']);

    const notFound = await primaryAgent.get('/api/v1/second-weighments/999999999');
    expect(notFound.status).toBe(404);
  });
});
