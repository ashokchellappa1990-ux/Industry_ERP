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
let truck10wTypeId = '';

const testUserIds: string[] = [];

async function registerAndLogin(suffix: string) {
  const agent = request.agent(app);
  const email = `vehicle-${suffix}-${randomUUID().slice(0, 8)}@erp-platform.local`;
  const password = 'CorrectHorseBattery1!';

  const registerResponse = await agent.post('/api/v1/auth/register').send({
    username: `veh${suffix}${randomUUID().slice(0, 6)}`,
    fullName: `Vehicle Test ${suffix}`,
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
    organizationName: 'Rock Solid Fleet Pvt Ltd',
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
    businessEmail: 'contact@rocksolidfleet.example',
    mobileNumber: '+919876500044',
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

async function createTransportCompany(agent: ReturnType<typeof request.agent>, organizationId: string, code: string) {
  const response = await agent.post('/api/v1/transport-companies').send({
    organizationId,
    transportCompanyCode: code,
    transportCompanyName: 'Southern Freight Movers',
    addresses: [
      {
        addressLine1: 'No. 7, Transport Nagar',
        countryCode: 'IN',
        stateId: tnStateId,
        city: 'Chennai',
        postalCode: '600001',
      },
    ],
  });
  expect(response.status).toBe(201);
  return response.body.data.transportCompany.id as string;
}

function validVehiclePayload(organizationId: string, vehicleNo: string, overrides: Record<string, unknown> = {}) {
  return {
    organizationId,
    vehicleNo,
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
      pool.query<{ id: string }>(`SELECT id FROM common_masters WHERE master_type = 'VEHICLE_TYPE' AND master_code = 'TRUCK_10W'`),
    ]);

    organizationTypeId = lookups[0].rows[0].id;
    industryTypeId = lookups[1].rows[0].id;
    tnStateId = lookups[2].rows[0].id;
    registeredOfficeId = lookups[3].rows[0].id;
    truck10wTypeId = lookups[4].rows[0].id;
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
        await pool.query(`DELETE FROM vehicles WHERE organization_id = ANY($1::bigint[])`, [orgIds]);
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

describe('Vehicle Master module (requires a reachable PostgreSQL database)', () => {
  it('rejects vehicle creation without an authenticated session', async () => {
    if (!databaseAvailable) {
      console.warn('Skipping: no reachable PostgreSQL database for integration tests');
      return;
    }

    const response = await request(app).post('/api/v1/vehicles').send(validVehiclePayload('1', 'NOAUTH-01'));
    expect(response.status).toBe(401);
  });

  it('rejects anonymous access to the vehicle list and summary', async () => {
    if (!databaseAvailable) return;

    expect((await request(app).get('/api/v1/vehicles')).status).toBe(401);
    expect((await request(app).get('/api/v1/vehicles/summary')).status).toBe(401);
  });

  it('creates a short-form (non-Own) vehicle, defaulting ownerType to Customer, and lists/views/edits it', async () => {
    if (!databaseAvailable) return;

    const { agent, organizationId } = await registerLoginAndSetUpOrganization('short', 'VEH-SHORT');

    const createResponse = await agent.post('/api/v1/vehicles').send(validVehiclePayload(organizationId, 'TN01AB1234'));
    expect(createResponse.status).toBe(201);
    const vehicleId = createResponse.body.data.vehicle.id as string;
    expect(createResponse.body.data.vehicle.ownerType).toBe('Customer');

    const listResponse = await agent.get('/api/v1/vehicles').query({ organizationId });
    expect(listResponse.status).toBe(200);
    expect(listResponse.body.data.items.some((item: { id: string }) => item.id === vehicleId)).toBe(true);

    const viewResponse = await agent.get(`/api/v1/vehicles/${vehicleId}/view`);
    expect(viewResponse.status).toBe(200);
    expect(viewResponse.body.data.vehicle.vehicleNo).toBe('TN01AB1234');
    expect(viewResponse.body.data.vehicle.ownerType).toBe('Customer');
    expect(Number(viewResponse.body.data.vehicle.capacity)).toBe(0);

    const editResponse = await agent.get(`/api/v1/vehicles/${vehicleId}/edit`);
    expect(editResponse.status).toBe(200);
    expect(editResponse.body.data.vehicle.vehicleNo).toBe('TN01AB1234');

    const statusResponse = await agent.patch(`/api/v1/vehicles/${vehicleId}/status`).send({ vehicleStatus: 'inactive' });
    expect(statusResponse.status).toBe(200);
    expect(statusResponse.body.data.vehicle.vehicleStatus).toBe('inactive');
  });

  it('creates a full "Own" profile vehicle with a vehicle type and a linked transport company', async () => {
    if (!databaseAvailable) return;

    const { agent, organizationId } = await registerLoginAndSetUpOrganization('own', 'VEH-OWN');
    const transportCompanyId = await createTransportCompany(agent, organizationId, 'TCO-VEH-01');

    const createResponse = await agent.post('/api/v1/vehicles').send(
      validVehiclePayload(organizationId, 'TN02CD5678', {
        ownerType: 'Own',
        vehicleTypeId: truck10wTypeId,
        make: 'Tata',
        model: 'Signa',
        manufacturingYear: 2020,
        capacity: 16,
        capacityUnit: 'Tons',
        transportCompanyId,
      }),
    );
    expect(createResponse.status).toBe(201);
    const vehicleId = createResponse.body.data.vehicle.id as string;

    const viewResponse = await agent.get(`/api/v1/vehicles/${vehicleId}/view`);
    expect(viewResponse.status).toBe(200);
    expect(viewResponse.body.data.vehicle.ownerType).toBe('Own');
    expect(viewResponse.body.data.vehicle.vehicleTypeName).toBe('Truck 10W');
    expect(viewResponse.body.data.vehicle.transportCompanyName).toBe('Southern Freight Movers');
    expect(Number(viewResponse.body.data.vehicle.capacity)).toBe(16);
  });

  it('rejects a manufacturing year outside 1950-2100, and a transport company from another organization', async () => {
    if (!databaseAvailable) return;

    const { agent, organizationId } = await registerLoginAndSetUpOrganization('validation', 'VEH-VAL');
    const { agent: otherAgent, organizationId: otherOrganizationId } = await registerLoginAndSetUpOrganization('other', 'VEH-OTHER');
    const otherTransportCompanyId = await createTransportCompany(otherAgent, otherOrganizationId, 'TCO-OTHER-01');

    const badYear = await agent.post('/api/v1/vehicles').send(validVehiclePayload(organizationId, 'TN03EF9012', { manufacturingYear: 1800 }));
    expect(badYear.status).toBe(422);
    expect(badYear.body.errors).toEqual(expect.arrayContaining([expect.objectContaining({ field: 'manufacturingYear' })]));

    const crossOrgTransportCompany = await agent
      .post('/api/v1/vehicles')
      .send(validVehiclePayload(organizationId, 'TN04GH3456', { transportCompanyId: otherTransportCompanyId }));
    expect(crossOrgTransportCompany.status).toBe(422);
    expect(crossOrgTransportCompany.body.errors).toEqual(expect.arrayContaining([expect.objectContaining({ field: 'transportCompanyId' })]));
  });

  it('rejects a vehicle no that already exists under the same tenant', async () => {
    if (!databaseAvailable) return;

    const { agent, organizationId } = await registerLoginAndSetUpOrganization('dupno', 'VEH-DUP');

    const first = await agent.post('/api/v1/vehicles').send(validVehiclePayload(organizationId, 'TN05IJ7890'));
    expect(first.status).toBe(201);

    const duplicate = await agent.post('/api/v1/vehicles').send(validVehiclePayload(organizationId, 'TN05IJ7890'));
    expect(duplicate.status).toBe(409);
  });
});
