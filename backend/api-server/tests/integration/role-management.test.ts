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
  const email = `role-${suffix}-${randomUUID().slice(0, 8)}@erp-platform.local`;
  const password = 'CorrectHorseBattery1!';

  const registerResponse = await agent.post('/api/v1/auth/register').send({
    username: `role${suffix}${randomUUID().slice(0, 6)}`,
    fullName: `Role Test ${suffix}`,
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
  return orgResponse.body.data.organization.id as string;
}

function validRolePayload(organizationId: string, roleCode: string, overrides: Record<string, unknown> = {}) {
  return {
    organizationId,
    roleCode,
    roleName: 'Branch Accountant',
    description: 'Can manage branch-level master data',
    permissionIds: [],
    ...overrides,
  };
}

// Registration is rate-limited to 5 attempts per 15 minutes per IP (see auth.routes.ts's
// registerRateLimiter), and an account may set up at most one organization (see
// organization-setup.service.ts's createOrganization) - so this suite stays at 3 registrations
// total, same budget-consciousness as discount.test.ts.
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
    ]);

    organizationTypeId = lookups[0].rows[0].id;
    industryTypeId = lookups[1].rows[0].id;
    tnStateId = lookups[2].rows[0].id;
    registeredOfficeId = lookups[3].rows[0].id;

    const primary = await registerAndLogin('primary');
    primaryAgent = primary.agent;
    primaryOrgId = await setUpOrganization(primaryAgent, 'ROL-PRI');

    const secondary = await registerAndLogin('secondary');
    secondAgent = secondary.agent;
    secondOrgId = await setUpOrganization(secondAgent, 'ROL-SEC');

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
      // Deleting the organization cascades to any custom role (and its role_permissions) scoped to
      // it, since roles.organization_id/role_permissions.role_id are both ON DELETE CASCADE.
      await pool.query(`DELETE FROM organizations WHERE tenant_id = ANY($1::bigint[])`, [tenantIds]);
      await pool.query(`DELETE FROM tenants WHERE id = ANY($1::bigint[])`, [tenantIds]);
    }

    await pool.query(`DELETE FROM user_credentials WHERE user_id = ANY($1::bigint[])`, [testUserIds]);
    await pool.query(`DELETE FROM users WHERE id = ANY($1::bigint[])`, [testUserIds]);
  }
  await closePool();
});

describe('Role Management module (requires a reachable PostgreSQL database)', () => {
  it('rejects anonymous access to every role endpoint', async () => {
    if (!databaseAvailable) {
      console.warn('Skipping: no reachable PostgreSQL database for integration tests');
      return;
    }

    expect((await request(app).get('/api/v1/roles')).status).toBe(401);
    expect((await request(app).get('/api/v1/roles/summary')).status).toBe(401);
    expect((await request(app).get('/api/v1/roles/permissions')).status).toBe(401);
    expect((await request(app).post('/api/v1/roles').send(validRolePayload('1', 'NOAUTH'))).status).toBe(401);
  });

  it('returns the platform permission catalog grouped by module, including the ROLE module', async () => {
    if (!databaseAvailable) return;

    const response = await primaryAgent.get('/api/v1/roles/permissions');
    expect(response.status).toBe(200);
    const catalog = response.body.data.catalog as { moduleCode: string; actions: { actionCode: string }[] }[];
    const roleGroup = catalog.find((group) => group.moduleCode === 'ROLE');
    expect(roleGroup).toBeDefined();
    expect(roleGroup?.actions.map((action) => action.actionCode).sort()).toEqual(['CREATE', 'EDIT', 'STATUS_TOGGLE', 'VIEW']);
  });

  it('always includes the system roles (ADMIN, MEMBER) in the list, and rejects editing them', async () => {
    if (!databaseAvailable) return;

    const listResponse = await primaryAgent.get('/api/v1/roles').query({ organizationId: primaryOrgId });
    expect(listResponse.status).toBe(200);
    const roleCodes = listResponse.body.data.items.map((item: { roleCode: string }) => item.roleCode);
    expect(roleCodes).toEqual(expect.arrayContaining(['ADMIN', 'MEMBER']));

    const adminRole = listResponse.body.data.items.find((item: { roleCode: string }) => item.roleCode === 'ADMIN');
    expect(adminRole.isSystem).toBe(true);

    const adminRoleRow = await pool.query<{ id: string }>(`SELECT id FROM roles WHERE role_code = 'ADMIN'`);
    const adminRoleId = adminRoleRow.rows[0].id;

    const editAttempt = await primaryAgent.put(`/api/v1/roles/${adminRoleId}`).send(validRolePayload(primaryOrgId, 'ADMIN', { roleName: 'Hacked' }));
    expect(editAttempt.status).toBe(403);

    const statusAttempt = await primaryAgent.patch(`/api/v1/roles/${adminRoleId}/status`).send({ roleStatus: 'inactive' });
    expect(statusAttempt.status).toBe(403);
  });

  it('creates, lists, views, edits and updates status for a custom role with a permission matrix', async () => {
    if (!databaseAvailable) return;

    const catalogResponse = await primaryAgent.get('/api/v1/roles/permissions');
    const catalog = catalogResponse.body.data.catalog as { moduleCode: string; actions: { id: string; actionCode: string }[] }[];
    const supplierGroup = catalog.find((group) => group.moduleCode === 'SUPPLIER')!;
    const viewPermissionId = supplierGroup.actions.find((action) => action.actionCode === 'VIEW')!.id;
    const createPermissionId = supplierGroup.actions.find((action) => action.actionCode === 'CREATE')!.id;

    const createResponse = await primaryAgent.post('/api/v1/roles').send(
      validRolePayload(primaryOrgId, 'STORE-KEEPER', { permissionIds: [viewPermissionId] }),
    );
    expect(createResponse.status).toBe(201);
    const roleId = createResponse.body.data.role.id as string;
    expect(createResponse.body.data.role.permissionCount).toBe(1);

    const listResponse = await primaryAgent.get('/api/v1/roles').query({ organizationId: primaryOrgId });
    expect(listResponse.status).toBe(200);
    expect(listResponse.body.data.items.some((item: { id: string }) => item.id === roleId)).toBe(true);

    const viewResponse = await primaryAgent.get(`/api/v1/roles/${roleId}/view`);
    expect(viewResponse.status).toBe(200);
    expect(viewResponse.body.data.role.roleCode).toBe('STORE-KEEPER');
    expect(viewResponse.body.data.role.grantedPermissionIds).toEqual([viewPermissionId]);

    const editResponse = await primaryAgent.get(`/api/v1/roles/${roleId}/edit`);
    expect(editResponse.status).toBe(200);
    expect(editResponse.body.data.role.permissionIds).toEqual([viewPermissionId]);

    const updateResponse = await primaryAgent.put(`/api/v1/roles/${roleId}`).send(
      validRolePayload(primaryOrgId, 'STORE-KEEPER', { roleName: 'Store Keeper - Updated', permissionIds: [viewPermissionId, createPermissionId] }),
    );
    expect(updateResponse.status).toBe(200);
    expect(updateResponse.body.data.role.permissionCount).toBe(2);

    const statusResponse = await primaryAgent.patch(`/api/v1/roles/${roleId}/status`).send({ roleStatus: 'inactive' });
    expect(statusResponse.status).toBe(200);
    expect(statusResponse.body.data.role.roleStatus).toBe('inactive');

    // Duplicate role code under the same organization is a conflict...
    const duplicate = await primaryAgent.post('/api/v1/roles').send(validRolePayload(primaryOrgId, 'STORE-KEEPER'));
    expect(duplicate.status).toBe(409);

    // ...but the same code is free to reuse under a different organization.
    const sameCodeOtherOrg = await secondAgent.post('/api/v1/roles').send(validRolePayload(secondOrgId, 'STORE-KEEPER'));
    expect(sameCodeOtherOrg.status).toBe(201);
  });

  it('rejects creating a role under an organization the user does not belong to', async () => {
    if (!databaseAvailable) return;

    const response = await outsiderAgent.post('/api/v1/roles').send(validRolePayload(primaryOrgId, 'INTRUDER'));
    expect(response.status).toBe(404);
  });

  it('rejects a permissionIds value that does not exist in the catalog', async () => {
    if (!databaseAvailable) return;

    const response = await primaryAgent.post('/api/v1/roles').send(validRolePayload(primaryOrgId, 'BAD-PERM', { permissionIds: ['999999999'] }));
    expect(response.status).toBe(422);
    expect(response.body.errors).toEqual(expect.arrayContaining([expect.objectContaining({ field: 'permissionIds' })]));
  });
});
