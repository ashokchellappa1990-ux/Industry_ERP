import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { createApp } from '../../src/app';
import { checkDatabaseHealth, closePool, pool } from '../../src/core/database/pool/pool';

const app = createApp();

const EXPECTED_ACCOUNT_CODES = [
  'PURCHASE_GRN_CLEARING',
  'FREIGHT_EXPENSE',
  'OTHER_CHARGES_EXPENSE',
  'ROUND_OFF',
  'CGST_INPUT_CREDIT',
  'SGST_INPUT_CREDIT',
  'IGST_INPUT_CREDIT',
  'ACCOUNTS_PAYABLE_TRADE_CREDITORS',
].sort();

let databaseAvailable = false;
let organizationTypeId = '';
let industryTypeId = '';
let tnStateId = '';
let registeredOfficeId = '';
let memberRoleId = '';

const testUserIds: string[] = [];

async function registerAndLogin(suffix: string) {
  const agent = request.agent(app);
  const email = `coa-${suffix}-${randomUUID().slice(0, 8)}@erp-platform.local`;
  const password = 'CorrectHorseBattery1!';

  const registerResponse = await agent.post('/api/v1/auth/register').send({
    username: `coa${suffix}${randomUUID().slice(0, 6)}`,
    fullName: `Chart of Accounts Test ${suffix}`,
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
    organizationName: 'Rock Solid Chart of Accounts Pvt Ltd',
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
    businessEmail: 'contact@rocksolidcoa.example',
    mobileNumber: '+919876500066',
    addresses: [
      {
        addressTypeId: registeredOfficeId,
        addressLine1: 'Plot 19, Industrial Estate',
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
      const orgRows = await pool.query<{ id: string }>(`SELECT id FROM organizations WHERE tenant_id = ANY($1::bigint[])`, [tenantIds]);
      const orgIds = orgRows.rows.map((row) => row.id);
      if (orgIds.length > 0) {
        await pool.query(`DELETE FROM chart_of_accounts WHERE organization_id = ANY($1::bigint[])`, [orgIds]);
      }
      await pool.query(`DELETE FROM organizations WHERE tenant_id = ANY($1::bigint[])`, [tenantIds]);
      await pool.query(`DELETE FROM tenants WHERE id = ANY($1::bigint[])`, [tenantIds]);
    }

    await pool.query(`DELETE FROM user_credentials WHERE user_id = ANY($1::bigint[])`, [testUserIds]);
    await pool.query(`DELETE FROM users WHERE id = ANY($1::bigint[])`, [testUserIds]);
  }
  await closePool();
});

describe('Chart of Accounts master (requires a reachable PostgreSQL database)', () => {
  it('rejects anonymous access', async () => {
    if (!databaseAvailable) {
      console.warn('Skipping: no reachable PostgreSQL database for integration tests');
      return;
    }

    expect((await request(app).get('/api/v1/chart-of-accounts').query({ organizationId: '1' })).status).toBe(401);
  });

  it('lists the full fixed set of system accounts on first access, even before any transaction has posted', async () => {
    if (!databaseAvailable) return;

    const { agent, organizationId } = await registerLoginAndSetUpOrganization('fresh', 'COA-FRESH');

    const response = await agent.get('/api/v1/chart-of-accounts').query({ organizationId });
    expect(response.status).toBe(200);

    const chartOfAccounts = response.body.data.chartOfAccounts as Array<{ accountCode: string; accountNumber: string; isSystemAccount: boolean }>;
    const accountCodes = chartOfAccounts.map((a) => a.accountCode).sort();
    expect(accountCodes).toEqual(EXPECTED_ACCOUNT_CODES);
    expect(chartOfAccounts.every((account) => account.isSystemAccount)).toBe(true);

    // Standard 3-level hierarchical Chart of Accounts numbering: Group (10000 Assets / 20000
    // Liabilities / 30000 Expenses) -> Subgroup -> Account - every account number is unique and
    // grouped under the right group range.
    const accountNumbers = chartOfAccounts.map((a) => a.accountNumber);
    expect(new Set(accountNumbers).size).toBe(accountNumbers.length);
    expect(chartOfAccounts.find((a) => a.accountCode === 'CGST_INPUT_CREDIT')?.accountNumber).toBe('11100');
    expect(chartOfAccounts.find((a) => a.accountCode === 'ACCOUNTS_PAYABLE_TRADE_CREDITORS')?.accountNumber).toBe('21100');
    expect(chartOfAccounts.find((a) => a.accountCode === 'PURCHASE_GRN_CLEARING')?.accountNumber).toBe('31100');
  });

  it('allows a MEMBER-role user to view the Chart of Accounts (VIEW-only module, no CREATE/EDIT exists)', async () => {
    if (!databaseAvailable) return;

    const { agent, userId, organizationId } = await registerLoginAndSetUpOrganization('member', 'COA-MEM');
    await downgradeToMember(userId, organizationId);

    const response = await agent.get('/api/v1/chart-of-accounts').query({ organizationId });
    expect(response.status).toBe(200);
    expect(response.body.data.chartOfAccounts).toHaveLength(EXPECTED_ACCOUNT_CODES.length);
  });

  it('rejects access to an organization the user does not belong to', async () => {
    if (!databaseAvailable) return;

    const { organizationId } = await registerLoginAndSetUpOrganization('owner', 'COA-OWN');
    const { agent: outsiderAgent } = await registerAndLogin('outsider');

    const response = await outsiderAgent.get('/api/v1/chart-of-accounts').query({ organizationId });
    expect(response.status).toBe(404);
  });
});
