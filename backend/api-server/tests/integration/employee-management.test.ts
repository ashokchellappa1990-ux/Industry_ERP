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
let administrationDeptId = '';
let salesDeptId = '';
let managerDesignationId = '';
let supervisorDesignationId = '';
let fullTimeEmploymentTypeId = '';

const testUserIds: string[] = [];

async function registerAndLogin(suffix: string) {
  const agent = request.agent(app);
  const email = `employee-${suffix}-${randomUUID().slice(0, 8)}@erp-platform.local`;
  const password = 'CorrectHorseBattery1!';

  const registerResponse = await agent.post('/api/v1/auth/register').send({
    username: `employee${suffix}${randomUUID().slice(0, 6)}`,
    fullName: `Employee Test ${suffix}`,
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

let primaryAgent: ReturnType<typeof request.agent>;
let primaryOrgId: string;
let primaryBranchId: string;
let secondAgent: ReturnType<typeof request.agent>;
let secondOrgId: string;
let secondBranchId: string;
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
      pool.query<{ id: string }>(`SELECT id FROM common_masters WHERE master_type = 'DEPARTMENT' AND master_code = 'ADMINISTRATION'`),
      pool.query<{ id: string }>(`SELECT id FROM common_masters WHERE master_type = 'DEPARTMENT' AND master_code = 'SALES'`),
      pool.query<{ id: string }>(`SELECT id FROM common_masters WHERE master_type = 'DESIGNATION' AND master_code = 'MANAGER'`),
      pool.query<{ id: string }>(`SELECT id FROM common_masters WHERE master_type = 'DESIGNATION' AND master_code = 'SUPERVISOR'`),
      pool.query<{ id: string }>(`SELECT id FROM common_masters WHERE master_type = 'EMPLOYMENT_TYPE' AND master_code = 'FULL_TIME'`),
    ]);

    organizationTypeId = lookups[0].rows[0].id;
    industryTypeId = lookups[1].rows[0].id;
    tnStateId = lookups[2].rows[0].id;
    registeredOfficeId = lookups[3].rows[0].id;
    headOfficeId = lookups[4].rows[0].id;
    administrationDeptId = lookups[5].rows[0].id;
    salesDeptId = lookups[6].rows[0].id;
    managerDesignationId = lookups[7].rows[0].id;
    supervisorDesignationId = lookups[8].rows[0].id;
    fullTimeEmploymentTypeId = lookups[9].rows[0].id;

    const primary = await registerLoginAndSetUpOrganization('primary', 'EMP-PRI');
    primaryAgent = primary.agent;
    primaryOrgId = primary.organizationId;
    primaryBranchId = await createBranch(primaryAgent, primaryOrgId, 'EMP-PRI-HO');

    const secondary = await registerLoginAndSetUpOrganization('secondary', 'EMP-SEC');
    secondAgent = secondary.agent;
    secondOrgId = secondary.organizationId;
    secondBranchId = await createBranch(secondAgent, secondOrgId, 'EMP-SEC-HO');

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
        // Null out self-references first - reporting_manager_id is ON DELETE RESTRICT, so deleting
        // an employee another employee still points to as manager would otherwise fail.
        await pool.query(`UPDATE employees SET reporting_manager_id = NULL WHERE organization_id = ANY($1::bigint[])`, [orgIds]);
        await pool.query(`DELETE FROM employees WHERE organization_id = ANY($1::bigint[])`, [orgIds]);
        await pool.query(`DELETE FROM branches WHERE organization_id = ANY($1::bigint[])`, [orgIds]);
        // addresses/contacts rows for these employees, branches and organizations cascade
        // automatically when the owning rows are deleted above/below.
      }
      await pool.query(`DELETE FROM organizations WHERE tenant_id = ANY($1::bigint[])`, [tenantIds]);
      await pool.query(`DELETE FROM tenants WHERE id = ANY($1::bigint[])`, [tenantIds]);
    }

    await pool.query(`DELETE FROM user_credentials WHERE user_id = ANY($1::bigint[])`, [testUserIds]);
    await pool.query(`DELETE FROM users WHERE id = ANY($1::bigint[])`, [testUserIds]);
  }
  await closePool();
});

describe('Employee Master module (requires a reachable PostgreSQL database)', () => {
  it('rejects anonymous access to every employee endpoint', async () => {
    if (!databaseAvailable) {
      console.warn('Skipping: no reachable PostgreSQL database for integration tests');
      return;
    }

    expect((await request(app).get('/api/v1/employees')).status).toBe(401);
    expect((await request(app).get('/api/v1/employees/summary')).status).toBe(401);
    expect((await request(app).get('/api/v1/employees/options').query({ organizationId: '1' })).status).toBe(401);
    expect((await request(app).post('/api/v1/employees').send(validEmployeePayload('1', '1', 'NOAUTH'))).status).toBe(401);
  });

  it('rejects creating an employee under an organization the user does not belong to', async () => {
    if (!databaseAvailable) return;

    const response = await outsiderAgent.post('/api/v1/employees').send(validEmployeePayload(primaryOrgId, primaryBranchId, 'INTRUDER'));
    expect(response.status).toBe(404);
  });

  it('rejects a branch that does not belong to the selected organization', async () => {
    if (!databaseAvailable) return;

    const response = await primaryAgent.post('/api/v1/employees').send(validEmployeePayload(primaryOrgId, secondBranchId, 'BAD-BRANCH'));
    expect(response.status).toBe(422);
    expect(response.body.errors).toEqual(expect.arrayContaining([expect.objectContaining({ field: 'branchId' })]));
  });

  it('creates, lists, views, edits and updates status for an employee with an address and emergency contact', async () => {
    if (!databaseAvailable) return;

    const createResponse = await primaryAgent.post('/api/v1/employees').send(
      validEmployeePayload(primaryOrgId, primaryBranchId, 'EMP-001', {
        dateOfBirth: '1990-05-20',
        gender: 'male',
        address: {
          addressLine1: 'No. 22, Lake View Street',
          countryCode: 'IN',
          stateId: tnStateId,
          city: 'Chennai',
          postalCode: '600005',
        },
        emergencyContact: {
          contactName: 'Lakshmi Subramaniam',
          relationship: 'Spouse',
          mobileNumber: '+919876543211',
        },
      }),
    );
    expect(createResponse.status).toBe(201);
    const employeeId = createResponse.body.data.employee.id as string;
    expect(createResponse.body.data.employee.employeeCode).toBe('EMP-001');

    const listResponse = await primaryAgent.get('/api/v1/employees').query({ organizationId: primaryOrgId });
    expect(listResponse.status).toBe(200);
    expect(listResponse.body.data.items.some((item: { id: string }) => item.id === employeeId)).toBe(true);

    const viewResponse = await primaryAgent.get(`/api/v1/employees/${employeeId}/view`);
    expect(viewResponse.status).toBe(200);
    expect(viewResponse.body.data.employee.employeeCode).toBe('EMP-001');
    expect(viewResponse.body.data.employee.address.city).toBe('Chennai');
    expect(viewResponse.body.data.employee.emergencyContact.contactName).toBe('Lakshmi Subramaniam');
    expect(viewResponse.body.data.employee.emergencyContact.relationship).toBe('Spouse');

    const editResponse = await primaryAgent.get(`/api/v1/employees/${employeeId}/edit`);
    expect(editResponse.status).toBe(200);
    expect(editResponse.body.data.employee.address.addressLine1).toBe('No. 22, Lake View Street');
    expect(editResponse.body.data.employee.emergencyContact.mobileNumber).toBe('+919876543211');

    const updateResponse = await primaryAgent.put(`/api/v1/employees/${employeeId}`).send(
      validEmployeePayload(primaryOrgId, primaryBranchId, 'EMP-001', {
        fullName: 'Karthik Subramaniam Updated',
        departmentId: salesDeptId,
        designationId: supervisorDesignationId,
      }),
    );
    expect(updateResponse.status).toBe(200);
    expect(updateResponse.body.data.employee.fullName).toBe('Karthik Subramaniam Updated');
    expect(updateResponse.body.data.employee.departmentName).toBe('Sales');

    // Updating without an address/emergency contact removes the previously stored ones.
    const afterUpdateEdit = await primaryAgent.get(`/api/v1/employees/${employeeId}/edit`);
    expect(afterUpdateEdit.body.data.employee.address).toBeUndefined();
    expect(afterUpdateEdit.body.data.employee.emergencyContact).toBeUndefined();

    const statusResponse = await primaryAgent.patch(`/api/v1/employees/${employeeId}/status`).send({ employeeStatus: 'inactive' });
    expect(statusResponse.status).toBe(200);
    expect(statusResponse.body.data.employee.employeeStatus).toBe('inactive');

    // Duplicate employee code under the same organization is a conflict...
    const duplicate = await primaryAgent.post('/api/v1/employees').send(validEmployeePayload(primaryOrgId, primaryBranchId, 'EMP-001'));
    expect(duplicate.status).toBe(409);

    // ...but the same code is free to reuse under a different organization.
    const sameCodeOtherOrg = await secondAgent.post('/api/v1/employees').send(validEmployeePayload(secondOrgId, secondBranchId, 'EMP-001'));
    expect(sameCodeOtherOrg.status).toBe(201);
  });

  it('supports a reporting manager within the same organization, excluding self from the options list', async () => {
    if (!databaseAvailable) return;

    const managerResponse = await primaryAgent.post('/api/v1/employees').send(validEmployeePayload(primaryOrgId, primaryBranchId, 'MGR-001'));
    expect(managerResponse.status).toBe(201);
    const managerId = managerResponse.body.data.employee.id as string;

    const optionsResponse = await primaryAgent.get('/api/v1/employees/options').query({ organizationId: primaryOrgId });
    expect(optionsResponse.status).toBe(200);
    expect(optionsResponse.body.data.employees.some((item: { id: string }) => item.id === managerId)).toBe(true);

    const excludingSelfResponse = await primaryAgent.get('/api/v1/employees/options').query({ organizationId: primaryOrgId, excludeEmployeeId: managerId });
    expect(excludingSelfResponse.status).toBe(200);
    expect(excludingSelfResponse.body.data.employees.some((item: { id: string }) => item.id === managerId)).toBe(false);

    const reportResponse = await primaryAgent.post('/api/v1/employees').send(
      validEmployeePayload(primaryOrgId, primaryBranchId, 'REP-001', { reportingManagerId: managerId }),
    );
    expect(reportResponse.status).toBe(201);
    expect(reportResponse.body.data.employee.id).not.toBe(managerId);

    const reportViewResponse = await primaryAgent.get(`/api/v1/employees/${reportResponse.body.data.employee.id}/view`);
    expect(reportViewResponse.body.data.employee.reportingManagerName).toBe('Karthik Subramaniam');

    // A reporting manager from a different organization is rejected.
    const crossOrgManager = await secondAgent.post('/api/v1/employees').send(validEmployeePayload(secondOrgId, secondBranchId, 'MGR-002'));
    const crossOrgManagerId = crossOrgManager.body.data.employee.id as string;

    const invalidReport = await primaryAgent.post('/api/v1/employees').send(
      validEmployeePayload(primaryOrgId, primaryBranchId, 'REP-002', { reportingManagerId: crossOrgManagerId }),
    );
    expect(invalidReport.status).toBe(422);
    expect(invalidReport.body.errors).toEqual(expect.arrayContaining([expect.objectContaining({ field: 'reportingManagerId' })]));
  });
});
