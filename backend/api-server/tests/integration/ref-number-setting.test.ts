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

const testUserIds: string[] = [];

async function registerAndLogin(suffix: string) {
  const agent = request.agent(app);
  const email = `refnum-${suffix}-${randomUUID().slice(0, 8)}@erp-platform.local`;
  const password = 'CorrectHorseBattery1!';

  const registerResponse = await agent.post('/api/v1/auth/register').send({
    username: `rn${suffix}${randomUUID().slice(0, 6)}`,
    fullName: `Ref Number Test ${suffix}`,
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
    organizationName: 'Rock Solid Ref Number Pvt Ltd',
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
    businessEmail: 'contact@rocksolidrefnumber.example',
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
    contacts: [
      {
        contactPerson: 'Ravi Shankar',
        mobileNumber: '+919876512345',
      },
    ],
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

async function createDispatchGateEntry(agent: ReturnType<typeof request.agent>, organizationId: string, branchId: string, vehicleId: string) {
  const response = await agent.post('/api/v1/gate-entries').send({ organizationId, branchId, entryType: 'DISPATCH', vehicleId });
  expect(response.status).toBe(201);
  return response.body.data.gateEntry as { id: string; gateEntryNo: string };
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
    ]);

    organizationTypeId = lookups[0].rows[0].id;
    industryTypeId = lookups[1].rows[0].id;
    tnStateId = lookups[2].rows[0].id;
    registeredOfficeId = lookups[3].rows[0].id;
    headOfficeId = lookups[4].rows[0].id;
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
        await pool.query(`DELETE FROM vehicles WHERE organization_id = ANY($1::bigint[])`, [orgIds]);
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

describe('Reference Number Setting module (requires a reachable PostgreSQL database)', () => {
  it('rejects anonymous access', async () => {
    if (!databaseAvailable) {
      console.warn('Skipping: no reachable PostgreSQL database for integration tests');
      return;
    }

    expect((await request(app).get('/api/v1/ref-number-settings').query({ organizationId: '1' })).status).toBe(401);
    expect((await request(app).put('/api/v1/ref-number-settings/1').send({ organizationId: '1', numberWidth: 6 })).status).toBe(401);
  });

  it('lists a default row for every known transaction type before any document is ever created, then increments it on each gate entry', async () => {
    if (!databaseAvailable) return;

    const { agent, organizationId } = await registerLoginAndSetUpOrganization('lazy', 'RN-LAZY');
    const branchId = await createBranch(agent, organizationId, 'RN-LAZY-BR');
    const vehicleId = await createVehicle(agent, organizationId, 'TN06AB1111');

    const beforeList = await agent.get('/api/v1/ref-number-settings').query({ organizationId });
    expect(beforeList.status).toBe(200);
    const settingBeforeFirstEntry = beforeList.body.data.settings.find((row: { transactionCode: string }) => row.transactionCode === 'VEHICLE_GATE_ENTRY');
    expect(settingBeforeFirstEntry).toBeDefined();
    expect(settingBeforeFirstEntry.nextNumber).toBe(1);
    expect(settingBeforeFirstEntry.prefix).toBe('GATE');

    const firstEntry = await createDispatchGateEntry(agent, organizationId, branchId, vehicleId);
    const currentYear = new Date().getUTCFullYear();
    const financialYear = new Date().getUTCMonth() + 1 >= 4 ? `${currentYear}-${currentYear + 1}` : `${currentYear - 1}-${currentYear}`;
    expect(firstEntry.gateEntryNo).toBe(`GATE/${financialYear}/000001`);

    const afterFirstList = await agent.get('/api/v1/ref-number-settings').query({ organizationId });
    expect(afterFirstList.status).toBe(200);
    const setting = afterFirstList.body.data.settings.find((row: { transactionCode: string }) => row.transactionCode === 'VEHICLE_GATE_ENTRY');
    expect(setting).toBeDefined();
    expect(setting.nextNumber).toBe(1);
    expect(setting.prefix).toBe('GATE');

    const secondEntry = await createDispatchGateEntry(agent, organizationId, branchId, vehicleId);
    expect(secondEntry.gateEntryNo).toBe(`GATE/${financialYear}/000002`);

    const afterSecondList = await agent.get('/api/v1/ref-number-settings').query({ organizationId });
    const settingAfterSecond = afterSecondList.body.data.settings.find((row: { transactionCode: string }) => row.transactionCode === 'VEHICLE_GATE_ENTRY');
    expect(settingAfterSecond.nextNumber).toBe(2);
  });

  it('applies updated prefix/separator/width/financial-year-inclusion to the next generated number', async () => {
    if (!databaseAvailable) return;

    const { agent, organizationId } = await registerLoginAndSetUpOrganization('update', 'RN-UPD');
    const branchId = await createBranch(agent, organizationId, 'RN-UPD-BR');
    const vehicleId = await createVehicle(agent, organizationId, 'TN07CD2222');

    await createDispatchGateEntry(agent, organizationId, branchId, vehicleId);

    const list = await agent.get('/api/v1/ref-number-settings').query({ organizationId });
    const setting = list.body.data.settings.find((row: { transactionCode: string }) => row.transactionCode === 'VEHICLE_GATE_ENTRY');

    const updateResponse = await agent.put(`/api/v1/ref-number-settings/${setting.id}`).send({
      organizationId,
      prefix: 'GTE',
      separator: '-',
      yearMonthFormat: 'NONE',
      resetFrequency: 'FINANCIAL_YEAR',
      numberWidth: 4,
      isActive: true,
    });
    expect(updateResponse.status).toBe(200);
    expect(updateResponse.body.data.setting.prefix).toBe('GTE');
    expect(updateResponse.body.data.setting.numberWidth).toBe(4);

    const nextEntry = await createDispatchGateEntry(agent, organizationId, branchId, vehicleId);
    expect(nextEntry.gateEntryNo).toBe('GTE-0002');
  });

  it('supports a combined month+year token with a monthly reset (e.g. VHGE-MMYY-sequence)', async () => {
    if (!databaseAvailable) return;

    const { agent, organizationId } = await registerLoginAndSetUpOrganization('month', 'RN-MONTH');
    const branchId = await createBranch(agent, organizationId, 'RN-MONTH-BR');
    const vehicleId = await createVehicle(agent, organizationId, 'TN09GH4444');

    const firstEntry = await createDispatchGateEntry(agent, organizationId, branchId, vehicleId);
    const currentYear = new Date().getUTCFullYear();
    const financialYear = new Date().getUTCMonth() + 1 >= 4 ? `${currentYear}-${currentYear + 1}` : `${currentYear - 1}-${currentYear}`;
    expect(firstEntry.gateEntryNo).toBe(`GATE/${financialYear}/000001`);

    const list = await agent.get('/api/v1/ref-number-settings').query({ organizationId });
    const setting = list.body.data.settings.find((row: { transactionCode: string }) => row.transactionCode === 'VEHICLE_GATE_ENTRY');
    expect(setting.yearMonthFormat).toBe('FINANCIAL_YEAR');
    expect(setting.resetFrequency).toBe('FINANCIAL_YEAR');

    const updateResponse = await agent.put(`/api/v1/ref-number-settings/${setting.id}`).send({
      organizationId,
      prefix: 'VHGE',
      separator: '-',
      yearMonthFormat: 'MONTH_YEAR',
      resetFrequency: 'MONTHLY',
      numberWidth: 6,
      isActive: true,
    });
    expect(updateResponse.status).toBe(200);
    expect(updateResponse.body.data.setting.yearMonthFormat).toBe('MONTH_YEAR');
    expect(updateResponse.body.data.setting.resetFrequency).toBe('MONTHLY');

    const monthYear = `${String(new Date().getUTCMonth() + 1).padStart(2, '0')}${String(new Date().getUTCFullYear()).slice(-2)}`;

    // Switching reset_frequency away from FINANCIAL_YEAR invalidates the previously stored period
    // token (it no longer matches any monthly token), so the very next number after the switch
    // resets to 1 - a correct, expected side effect of changing reset granularity mid-stream.
    const secondEntry = await createDispatchGateEntry(agent, organizationId, branchId, vehicleId);
    expect(secondEntry.gateEntryNo).toBe(`VHGE-${monthYear}-000001`);

    // A further entry in the same month then increments normally, without resetting again.
    const thirdEntry = await createDispatchGateEntry(agent, organizationId, branchId, vehicleId);
    expect(thirdEntry.gateEntryNo).toBe(`VHGE-${monthYear}-000002`);
  });

  it('rejects a numberWidth outside 1-10 and updating a setting that belongs to another organization', async () => {
    if (!databaseAvailable) return;

    const { agent, organizationId } = await registerLoginAndSetUpOrganization('validation', 'RN-VAL');
    const branchId = await createBranch(agent, organizationId, 'RN-VAL-BR');
    const vehicleId = await createVehicle(agent, organizationId, 'TN08EF3333');
    await createDispatchGateEntry(agent, organizationId, branchId, vehicleId);

    const list = await agent.get('/api/v1/ref-number-settings').query({ organizationId });
    const setting = list.body.data.settings.find((row: { transactionCode: string }) => row.transactionCode === 'VEHICLE_GATE_ENTRY');

    const badWidth = await agent.put(`/api/v1/ref-number-settings/${setting.id}`).send({
      organizationId,
      prefix: 'GATE',
      separator: '/',
      numberWidth: 11,
      isActive: true,
    });
    expect(badWidth.status).toBe(422);

    const { organizationId: otherOrganizationId } = await registerLoginAndSetUpOrganization('other', 'RN-OTHER');
    const crossOrgUpdate = await agent.put(`/api/v1/ref-number-settings/${setting.id}`).send({
      organizationId: otherOrganizationId,
      prefix: 'GATE',
      separator: '/',
      numberWidth: 6,
      isActive: true,
    });
    expect(crossOrgUpdate.status).toBe(404);
  });
});
