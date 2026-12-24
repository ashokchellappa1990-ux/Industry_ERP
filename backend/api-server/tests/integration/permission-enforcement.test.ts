import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { createApp } from '../../src/app';
import { checkDatabaseHealth, closePool, pool } from '../../src/core/database/pool/pool';

const app = createApp();

// Verifies the permission-enforcement retrofit (migration 051 + core/authorization/ +
// per-module service checks) actually denies a non-ADMIN user, using Branch + Employee as the
// representative pair. There is no "assign role to user" (User Master) flow yet, so the only way
// to put a user on a non-ADMIN role today is a direct SQL update of
// user_organization_memberships.role_id - this is a stand-in for that not-yet-built flow, not a
// new testing convention (other integration tests in this suite already reach into the database
// directly for setup, e.g. branch.test.ts's inactive-organization check).

let databaseAvailable = false;
let organizationTypeId = '';
let industryTypeId = '';
let tnStateId = '';
let registeredOfficeId = '';
let headOfficeId = '';
let administrationDeptId = '';
let managerDesignationId = '';
let fullTimeEmploymentTypeId = '';
let memberRoleId = '';

const testUserIds: string[] = [];

async function registerAndLogin(suffix: string) {
  const agent = request.agent(app);
  const email = `perm-${suffix}-${randomUUID().slice(0, 8)}@erp-platform.local`;
  const password = 'CorrectHorseBattery1!';

  const registerResponse = await agent.post('/api/v1/auth/register').send({
    username: `perm${suffix}${randomUUID().slice(0, 6)}`,
    fullName: `Permission Test ${suffix}`,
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
    contacts: [{ contactPerson: 'Ravi Shankar', mobileNumber: '+919876512345' }],
    taxRegistrations: [],
    isPrimaryBranch: false,
    bankAccounts: [],
    ...overrides,
  };
}

function validEmployeePayload(organizationId: string, branchId: string, employeeCode: string, overrides: Record<string, unknown> = {}) {
  return {
    organizationId,
    branchId,
    employeeCode,
    fullName: 'Karthik Subramaniam',
    mobileNumber: '+919876543210',
    departmentId: administrationDeptId,
    designationId: managerDesignationId,
    employmentTypeId: fullTimeEmploymentTypeId,
    dateOfJoining: '2024-01-15',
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
      pool.query<{ id: string }>(`SELECT id FROM common_masters WHERE master_type = 'BRANCH_ENTITY_TYPE' AND master_code = 'HEAD_OFFICE'`),
      pool.query<{ id: string }>(`SELECT id FROM common_masters WHERE master_type = 'DEPARTMENT' AND master_code = 'ADMINISTRATION'`),
      pool.query<{ id: string }>(`SELECT id FROM common_masters WHERE master_type = 'DESIGNATION' AND master_code = 'MANAGER'`),
      pool.query<{ id: string }>(`SELECT id FROM common_masters WHERE master_type = 'EMPLOYMENT_TYPE' AND master_code = 'FULL_TIME'`),
      pool.query<{ id: string }>(`SELECT id FROM roles WHERE role_code = 'MEMBER'`),
    ]);

    organizationTypeId = lookups[0].rows[0].id;
    industryTypeId = lookups[1].rows[0].id;
    tnStateId = lookups[2].rows[0].id;
    registeredOfficeId = lookups[3].rows[0].id;
    headOfficeId = lookups[4].rows[0].id;
    administrationDeptId = lookups[5].rows[0].id;
    managerDesignationId = lookups[6].rows[0].id;
    fullTimeEmploymentTypeId = lookups[7].rows[0].id;
    memberRoleId = lookups[8].rows[0].id;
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
        await pool.query(`UPDATE employees SET reporting_manager_id = NULL WHERE organization_id = ANY($1::bigint[])`, [orgIds]);
        await pool.query(`DELETE FROM employees WHERE organization_id = ANY($1::bigint[])`, [orgIds]);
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

describe('Permission enforcement retrofit (requires a reachable PostgreSQL database)', () => {
  it('denies a MEMBER-role user from creating/editing/toggling a branch, while list/view still succeed', async () => {
    if (!databaseAvailable) return;

    const { agent, userId, organizationId } = await registerLoginAndSetUpOrganization('branch', 'PERM-BR');

    const createResponse = await agent.post('/api/v1/branches').send(validBranchPayload(organizationId, 'PERM-BR-01'));
    expect(createResponse.status).toBe(201);
    const branchId: string = createResponse.body.data.branch.id;

    await downgradeToMember(userId, organizationId);

    expect((await agent.get('/api/v1/branches')).status).toBe(200);
    expect((await agent.get('/api/v1/branches/summary')).status).toBe(200);
    expect((await agent.get(`/api/v1/branches/${branchId}/view`)).status).toBe(200);

    const deniedCreate = await agent.post('/api/v1/branches').send(validBranchPayload(organizationId, 'PERM-BR-02'));
    expect(deniedCreate.status).toBe(403);

    const deniedUpdate = await agent.put(`/api/v1/branches/${branchId}`).send(validBranchPayload(organizationId, 'PERM-BR-01-RENAMED'));
    expect(deniedUpdate.status).toBe(403);

    const deniedStatusToggle = await agent.patch(`/api/v1/branches/${branchId}/status`).send({ branchStatus: 'inactive' });
    expect(deniedStatusToggle.status).toBe(403);

    // getBranchForEdit is gated behind VIEW (not EDIT) - a MEMBER can still load the edit-form
    // data for display, even though the PUT itself (asserted above) is denied.
    expect((await agent.get(`/api/v1/branches/${branchId}/edit`)).status).toBe(200);
  });

  it('denies a MEMBER-role user from creating/editing/toggling an employee, while list/view still succeed', async () => {
    if (!databaseAvailable) return;

    const { agent, userId, organizationId } = await registerLoginAndSetUpOrganization('employee', 'PERM-EMP');

    const branchResponse = await agent.post('/api/v1/branches').send(validBranchPayload(organizationId, 'PERM-EMP-HO'));
    expect(branchResponse.status).toBe(201);
    const branchId: string = branchResponse.body.data.branch.id;

    const createResponse = await agent.post('/api/v1/employees').send(validEmployeePayload(organizationId, branchId, 'PERM-EMP-01'));
    expect(createResponse.status).toBe(201);
    const employeeId: string = createResponse.body.data.employee.id;

    await downgradeToMember(userId, organizationId);

    expect((await agent.get('/api/v1/employees').query({ organizationId })).status).toBe(200);
    expect((await agent.get('/api/v1/employees/summary')).status).toBe(200);
    expect((await agent.get(`/api/v1/employees/${employeeId}/view`)).status).toBe(200);

    const deniedCreate = await agent.post('/api/v1/employees').send(validEmployeePayload(organizationId, branchId, 'PERM-EMP-02'));
    expect(deniedCreate.status).toBe(403);

    const deniedUpdate = await agent.put(`/api/v1/employees/${employeeId}`).send(validEmployeePayload(organizationId, branchId, 'PERM-EMP-01'));
    expect(deniedUpdate.status).toBe(403);

    const deniedStatusToggle = await agent.patch(`/api/v1/employees/${employeeId}/status`).send({ employeeStatus: 'inactive' });
    expect(deniedStatusToggle.status).toBe(403);

    // Same as branch's edit-form endpoint: gated behind VIEW, not EDIT.
    expect((await agent.get(`/api/v1/employees/${employeeId}/edit`)).status).toBe(200);
  });

  it('still allows an ADMIN-role user (default, no role assignment flow exists yet) full access', async () => {
    if (!databaseAvailable) return;

    const { agent, organizationId } = await registerLoginAndSetUpOrganization('admin', 'PERM-ADMIN');

    const createResponse = await agent.post('/api/v1/branches').send(validBranchPayload(organizationId, 'PERM-ADMIN-01'));
    expect(createResponse.status).toBe(201);
    const branchId: string = createResponse.body.data.branch.id;

    const updateResponse = await agent.put(`/api/v1/branches/${branchId}`).send(validBranchPayload(organizationId, 'PERM-ADMIN-01-RENAMED'));
    expect(updateResponse.status).toBe(200);

    const statusResponse = await agent.patch(`/api/v1/branches/${branchId}/status`).send({ branchStatus: 'inactive' });
    expect(statusResponse.status).toBe(200);
  });
});
