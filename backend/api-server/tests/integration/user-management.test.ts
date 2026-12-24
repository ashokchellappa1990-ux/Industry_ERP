import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { createApp } from '../../src/app';
import { checkDatabaseHealth, closePool, pool } from '../../src/core/database/pool/pool';

const app = createApp();

// Verifies the User Master module: an ADMIN can create a new user scoped to their own
// organization with a role, the created user must change their temporary password on first
// login, and the real permission-enforcement framework (built for Segment 2, previously only
// exercisable via a direct-SQL role swap) now denies a MEMBER-role user exactly as it does for
// every other module.

let databaseAvailable = false;
let organizationTypeId = '';
let industryTypeId = '';
let tnStateId = '';
let registeredOfficeId = '';
let memberRoleId = '';

const testUserIds: string[] = [];

async function registerAndLogin(suffix: string) {
  const agent = request.agent(app);
  const email = `usermaster-${suffix}-${randomUUID().slice(0, 8)}@erp-platform.local`;
  const password = 'CorrectHorseBattery1!';

  const registerResponse = await agent.post('/api/v1/auth/register').send({
    username: `um${suffix}${randomUUID().slice(0, 6)}`,
    fullName: `User Master Test ${suffix}`,
    email,
    mobileNumber: `+1${Math.floor(1_000_000_000 + Math.random() * 8_999_999_999)}`,
    password,
    confirmPassword: password,
  });

  const userId: string = registerResponse.body.data.user.id;
  testUserIds.push(userId);

  await agent.post('/api/v1/auth/login').send({ email, password });

  return { agent, userId, email, password };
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
    mobileNumber: '+919876500088',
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

function validCreateUserPayload(organizationId: string, roleId: string, suffix: string, overrides: Record<string, unknown> = {}) {
  return {
    organizationId,
    username: `newuser${suffix}${randomUUID().slice(0, 6)}`,
    fullName: 'Priya Natarajan',
    email: `newuser-${suffix}-${randomUUID().slice(0, 8)}@erp-platform.local`,
    mobileNumber: `+1${Math.floor(1_000_000_000 + Math.random() * 8_999_999_999)}`,
    temporaryPassword: 'TempPassw0rd!1',
    roleId,
    ...overrides,
  };
}

async function downgradeToMember(userId: string, organizationId: string) {
  await pool.query(`UPDATE user_organization_memberships SET role_id = $1 WHERE user_id = $2 AND organization_id = $3`, [
    memberRoleId,
    userId,
    organizationId,
  ]);
}

beforeAll(async () => {
  databaseAvailable = await checkDatabaseHealth();

  if (databaseAvailable) {
    const lookups = await Promise.all([
      pool.query<{ id: string }>(`SELECT id FROM common_masters WHERE master_type = 'ORGANIZATION_TYPE' AND master_code = 'PRIVATE_LIMITED'`),
      pool.query<{ id: string }>(`SELECT id FROM common_masters WHERE master_type = 'INDUSTRY_TYPE' AND master_code = 'CRUSHER'`),
      pool.query<{ id: string }>(`SELECT id FROM common_masters WHERE master_type = 'STATE' AND master_code = 'IN-TN'`),
      pool.query<{ id: string }>(`SELECT id FROM common_masters WHERE master_type = 'ADDRESS_TYPE' AND master_code = 'REGISTERED_OFFICE'`),
      pool.query<{ id: string }>(`SELECT id FROM roles WHERE role_code = 'MEMBER'`),
    ]);

    organizationTypeId = lookups[0].rows[0].id;
    industryTypeId = lookups[1].rows[0].id;
    tnStateId = lookups[2].rows[0].id;
    registeredOfficeId = lookups[3].rows[0].id;
    memberRoleId = lookups[4].rows[0].id;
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
      await pool.query(`DELETE FROM organizations WHERE tenant_id = ANY($1::bigint[])`, [tenantIds]);
      await pool.query(`DELETE FROM tenants WHERE id = ANY($1::bigint[])`, [tenantIds]);
    }

    await pool.query(`DELETE FROM user_credentials WHERE user_id = ANY($1::bigint[])`, [testUserIds]);
    await pool.query(`DELETE FROM users WHERE id = ANY($1::bigint[])`, [testUserIds]);
  }
  await closePool();
});

describe('User Master (requires a reachable PostgreSQL database)', () => {
  it('lets an ADMIN create a user with a role, who must change their temporary password on first login', async () => {
    if (!databaseAvailable) return;

    const { agent, organizationId } = await registerLoginAndSetUpOrganization('create', 'UM-CREATE');

    const payload = validCreateUserPayload(organizationId, memberRoleId, 'create');
    const createResponse = await agent.post('/api/v1/users').send(payload);
    expect(createResponse.status).toBe(201);
    expect(createResponse.body.data.user.roleCode).toBe('MEMBER');
    expect(createResponse.body.data.user.userStatus).toBe('active');

    const newUserId: string = createResponse.body.data.user.id;
    testUserIds.push(newUserId);

    const newUserAgent = request.agent(app);
    const loginResponse = await newUserAgent.post('/api/v1/auth/login').send({ email: payload.email, password: payload.temporaryPassword });
    expect(loginResponse.status).toBe(200);
    expect(loginResponse.body.data.user.mustChangePassword).toBe(true);

    const changePasswordResponse = await newUserAgent.post('/api/v1/auth/change-password').send({
      currentPassword: payload.temporaryPassword,
      newPassword: 'BrandNewPassw0rd!2',
      confirmNewPassword: 'BrandNewPassw0rd!2',
    });
    expect(changePasswordResponse.status).toBe(200);

    const sessionResponse = await newUserAgent.get('/api/v1/auth/session');
    expect(sessionResponse.body.data.user.mustChangePassword).toBe(false);

    // The old temporary password no longer works; the new one does.
    const staleLoginAgent = request.agent(app);
    const staleLogin = await staleLoginAgent.post('/api/v1/auth/login').send({ email: payload.email, password: payload.temporaryPassword });
    expect(staleLogin.status).toBe(401);

    const freshLoginAgent = request.agent(app);
    const freshLogin = await freshLoginAgent.post('/api/v1/auth/login').send({ email: payload.email, password: 'BrandNewPassw0rd!2' });
    expect(freshLogin.status).toBe(200);
  });

  it('rejects a duplicate username with a 409 conflict', async () => {
    if (!databaseAvailable) return;

    const { agent, organizationId } = await registerLoginAndSetUpOrganization('dup', 'UM-DUP');

    const payload = validCreateUserPayload(organizationId, memberRoleId, 'dup');
    const firstResponse = await agent.post('/api/v1/users').send(payload);
    expect(firstResponse.status).toBe(201);
    testUserIds.push(firstResponse.body.data.user.id);

    const secondPayload = validCreateUserPayload(organizationId, memberRoleId, 'dup', { username: payload.username });
    const secondResponse = await agent.post('/api/v1/users').send(secondPayload);
    expect(secondResponse.status).toBe(409);
    expect(secondResponse.body.errors[0].field).toBe('username');
  });

  it('denies a MEMBER-role user from creating/editing/toggling users, while list/view still succeed', async () => {
    if (!databaseAvailable) return;

    const { agent, userId, organizationId } = await registerLoginAndSetUpOrganization('perm', 'UM-PERM');

    const payload = validCreateUserPayload(organizationId, memberRoleId, 'perm');
    const createResponse = await agent.post('/api/v1/users').send(payload);
    expect(createResponse.status).toBe(201);
    const targetUserId: string = createResponse.body.data.user.id;
    testUserIds.push(targetUserId);

    await downgradeToMember(userId, organizationId);

    expect((await agent.get('/api/v1/users')).status).toBe(200);
    expect((await agent.get('/api/v1/users/summary')).status).toBe(200);
    expect((await agent.get(`/api/v1/users/${targetUserId}/view`)).status).toBe(200);

    const deniedCreate = await agent.post('/api/v1/users').send(validCreateUserPayload(organizationId, memberRoleId, 'perm2'));
    expect(deniedCreate.status).toBe(403);

    const deniedUpdate = await agent.put(`/api/v1/users/${targetUserId}`).send({
      organizationId,
      fullName: 'Renamed User',
      email: payload.email,
      mobileNumber: payload.mobileNumber,
      roleId: memberRoleId,
    });
    expect(deniedUpdate.status).toBe(403);

    const deniedStatusToggle = await agent.patch(`/api/v1/users/${targetUserId}/status`).send({ userStatus: 'suspended' });
    expect(deniedStatusToggle.status).toBe(403);

    // getUserForEdit is gated behind VIEW (not EDIT) - a MEMBER can still load the edit-form data
    // for display, even though the PUT itself (asserted above) is denied.
    expect((await agent.get(`/api/v1/users/${targetUserId}/edit`)).status).toBe(200);
  });

  it('still allows an ADMIN-role user (default, no invite flow exists yet) full access', async () => {
    if (!databaseAvailable) return;

    const { agent, organizationId } = await registerLoginAndSetUpOrganization('admin', 'UM-ADMIN');

    const payload = validCreateUserPayload(organizationId, memberRoleId, 'admin');
    const createResponse = await agent.post('/api/v1/users').send(payload);
    expect(createResponse.status).toBe(201);
    const targetUserId: string = createResponse.body.data.user.id;
    testUserIds.push(targetUserId);

    const updateResponse = await agent.put(`/api/v1/users/${targetUserId}`).send({
      organizationId,
      fullName: 'Renamed User',
      email: payload.email,
      mobileNumber: payload.mobileNumber,
      roleId: memberRoleId,
    });
    expect(updateResponse.status).toBe(200);
    expect(updateResponse.body.data.user.fullName).toBe('Renamed User');

    const statusResponse = await agent.patch(`/api/v1/users/${targetUserId}/status`).send({ userStatus: 'suspended' });
    expect(statusResponse.status).toBe(200);
    expect(statusResponse.body.data.user.userStatus).toBe('suspended');
  });
});
