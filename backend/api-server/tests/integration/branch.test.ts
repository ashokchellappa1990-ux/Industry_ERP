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
let crusherPlantId = '';
let savingsAccountTypeId = '';
let generalOperationsPurposeId = '';
let gstTaxTypeId = '';
let panTaxTypeId = '';
let tanTaxTypeId = '';
let individualEntityNatureId = '';
let companyEntityNatureId = '';

const testUserIds: string[] = [];

// The register endpoint is rate-limited (5 attempts per 15 minutes, shared across this whole
// test file's single app instance) - every test below reuses one of a small, fixed number of
// registered users/organizations instead of registering a fresh one per assertion.
async function registerAndLogin(suffix: string) {
  const agent = request.agent(app);
  const email = `branch-${suffix}-${randomUUID().slice(0, 8)}@erp-platform.local`;
  const password = 'CorrectHorseBattery1!';

  const registerResponse = await agent.post('/api/v1/auth/register').send({
    username: `branch${suffix}${randomUUID().slice(0, 6)}`,
    fullName: `Branch Test ${suffix}`,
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

function bankAccountPayload(overrides: Record<string, unknown> = {}) {
  return {
    bankName: 'State Bank of India',
    bankBranchName: 'Mount Road Branch',
    accountHolderName: 'Rock Solid Crushers Pvt Ltd',
    accountNumber: '00123456789',
    confirmAccountNumber: '00123456789',
    accountTypeId: savingsAccountTypeId,
    countryCode: 'IN',
    currencyCode: 'INR',
    accountPurposeId: generalOperationsPurposeId,
    isPrimaryAccount: false,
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
      pool.query<{ id: string }>(`SELECT id FROM common_masters WHERE master_type = 'BRANCH_ENTITY_TYPE' AND master_code = 'CRUSHER_PLANT'`),
      pool.query<{ id: string }>(`SELECT id FROM common_masters WHERE master_type = 'ACCOUNT_TYPE' AND master_code = 'SAVINGS'`),
      pool.query<{ id: string }>(`SELECT id FROM common_masters WHERE master_type = 'ACCOUNT_PURPOSE' AND master_code = 'GENERAL_OPERATIONS'`),
      pool.query<{ id: string }>(`SELECT id FROM common_masters WHERE master_type = 'TAX_TYPE' AND master_code = 'IN-GST'`),
      pool.query<{ id: string }>(`SELECT id FROM common_masters WHERE master_type = 'TAX_TYPE' AND master_code = 'IN-PAN'`),
      pool.query<{ id: string }>(`SELECT id FROM common_masters WHERE master_type = 'TAX_TYPE' AND master_code = 'IN-TAN'`),
      pool.query<{ id: string }>(`SELECT id FROM common_masters WHERE master_type = 'ENTITY_NATURE' AND master_code = 'INDIVIDUAL'`),
      pool.query<{ id: string }>(`SELECT id FROM common_masters WHERE master_type = 'ENTITY_NATURE' AND master_code = 'COMPANY'`),
    ]);

    organizationTypeId = lookups[0].rows[0].id;
    industryTypeId = lookups[1].rows[0].id;
    tnStateId = lookups[2].rows[0].id;
    registeredOfficeId = lookups[3].rows[0].id;
    headOfficeId = lookups[4].rows[0].id;
    crusherPlantId = lookups[5].rows[0].id;
    savingsAccountTypeId = lookups[6].rows[0].id;
    generalOperationsPurposeId = lookups[7].rows[0].id;
    gstTaxTypeId = lookups[8].rows[0].id;
    panTaxTypeId = lookups[9].rows[0].id;
    tanTaxTypeId = lookups[10].rows[0].id;
    individualEntityNatureId = lookups[11].rows[0].id;
    companyEntityNatureId = lookups[12].rows[0].id;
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
        await pool.query(`DELETE FROM bank_accounts WHERE branch_id IN (SELECT id FROM branches WHERE organization_id = ANY($1::bigint[]))`, [
          orgIds,
        ]);
        // addresses/contacts/tax_registrations rows for these branches and organizations cascade
        // automatically when the branches/organizations themselves are deleted below.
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

describe('Branch Master module (requires a reachable PostgreSQL database)', () => {
  it('rejects branch creation without an authenticated session', async () => {
    if (!databaseAvailable) {
      console.warn('Skipping: no reachable PostgreSQL database for integration tests');
      return;
    }

    const response = await request(app).post('/api/v1/branches').send(validBranchPayload('1', 'NOAUTH'));
    expect(response.status).toBe(401);
  });

  it('rejects anonymous access to the branch list and summary', async () => {
    if (!databaseAvailable) return;

    expect((await request(app).get('/api/v1/branches')).status).toBe(401);
    expect((await request(app).get('/api/v1/branches/summary')).status).toBe(401);
  });

  it('creates, lists, views, edits, updates status, and enforces branch-level validation rules', async () => {
    if (!databaseAvailable) return;

    const { agent, organizationId } = await registerLoginAndSetUpOrganization('happy', 'BR-HAPPY');

    const beforeSummary = await agent.get('/api/v1/branches/summary');
    expect(beforeSummary.body.data.summary).toEqual({ total: 0, active: 0, inactive: 0 });

    const createResponse = await agent.post('/api/v1/branches').send(
      validBranchPayload(organizationId, 'HO-01', {
        isPrimaryBranch: true,
        bankAccounts: [bankAccountPayload({ isPrimaryAccount: true })],
      }),
    );
    expect(createResponse.status).toBe(201);
    const created = createResponse.body.data.branch;
    expect(created.branchCode).toBe('HO-01');
    expect(created.branchEntityTypeName).toBe('Head Office');
    expect(created.countryName).toBeTruthy();
    expect(created.stateName).toBeTruthy();
    expect(created.organizationName).toBeTruthy();
    expect(created.isPrimaryBranch).toBe(true);

    const branchId: string = created.id;

    const afterSummary = await agent.get('/api/v1/branches/summary');
    expect(afterSummary.body.data.summary).toEqual({ total: 1, active: 1, inactive: 0 });

    const listResponse = await agent.get('/api/v1/branches').query({ search: 'HO-01' });
    expect(listResponse.status).toBe(200);
    expect(listResponse.body.data.items).toHaveLength(1);
    expect(listResponse.body.data.totalCount).toBe(1);
    expect(listResponse.body.data.items[0].branchCode).toBe('HO-01');

    const today = new Date().toISOString().slice(0, 10);
    const matchingDateRange = await agent.get('/api/v1/branches').query({ search: 'HO-01', createdAtFrom: today, createdAtTo: today });
    expect(matchingDateRange.status).toBe(200);
    expect(matchingDateRange.body.data.totalCount).toBe(1);

    const nonMatchingDateRange = await agent.get('/api/v1/branches').query({ search: 'HO-01', createdAtFrom: '2099-01-01' });
    expect(nonMatchingDateRange.status).toBe(200);
    expect(nonMatchingDateRange.body.data.totalCount).toBe(0);

    const viewResponse = await agent.get(`/api/v1/branches/${branchId}/view`);
    expect(viewResponse.status).toBe(200);
    const viewDetail = viewResponse.body.data.branch;
    expect(viewDetail.branchCode).toBe('HO-01');
    expect(viewDetail.branchEntityTypeName).toBe('Head Office');
    expect(viewDetail.addresses).toHaveLength(1);
    expect(viewDetail.addresses[0].countryName).toBeTruthy();
    expect(viewDetail.addresses[0].stateName).toBeTruthy();
    expect(viewDetail.bankAccounts).toHaveLength(1);
    expect(viewDetail.bankAccounts[0].maskedAccountNumber).toBe('\u2022\u2022\u2022\u2022 6789');
    expect(viewDetail.bankAccounts[0].maskedAccountNumber).not.toContain('00123456789');

    const editResponse = await agent.get(`/api/v1/branches/${branchId}/edit`);
    expect(editResponse.status).toBe(200);
    const editDetail = editResponse.body.data.branch;
    expect(editDetail.branchCode).toBe('HO-01');
    expect(editDetail.bankAccounts).toHaveLength(1);
    // The edit form needs the real account number to pre-fill, unlike the view/list screens.
    expect(editDetail.bankAccounts[0].accountNumber).toBe('00123456789');

    const updateResponse = await agent.put(`/api/v1/branches/${branchId}`).send(
      validBranchPayload(organizationId, 'HO-01-RENAMED', {
        branchName: 'Chennai Head Office Renamed',
        isPrimaryBranch: true,
        bankAccounts: [bankAccountPayload({ isPrimaryAccount: true, accountNumber: '00987654321', confirmAccountNumber: '00987654321' })],
      }),
    );
    expect(updateResponse.status).toBe(200);
    expect(updateResponse.body.data.branch.branchCode).toBe('HO-01-RENAMED');

    const updatedEdit = await agent.get(`/api/v1/branches/${branchId}/edit`);
    expect(updatedEdit.body.data.branch.branchName).toBe('Chennai Head Office Renamed');
    expect(updatedEdit.body.data.branch.bankAccounts).toHaveLength(1);
    expect(updatedEdit.body.data.branch.bankAccounts[0].accountNumber).toBe('00987654321');

    const deactivateResponse = await agent.patch(`/api/v1/branches/${branchId}/status`).send({ branchStatus: 'inactive' });
    expect(deactivateResponse.status).toBe(200);
    expect(deactivateResponse.body.data.branch.branchStatus).toBe('inactive');

    const summaryAfterDeactivate = await agent.get('/api/v1/branches/summary');
    expect(summaryAfterDeactivate.body.data.summary).toEqual({ total: 1, active: 0, inactive: 1 });

    const reactivateResponse = await agent.patch(`/api/v1/branches/${branchId}/status`).send({ branchStatus: 'active' });
    expect(reactivateResponse.status).toBe(200);
    expect(reactivateResponse.body.data.branch.branchStatus).toBe('active');

    // A second branch, a different entity type, under the same organization.
    const secondBranch = await agent.post('/api/v1/branches').send(
      validBranchPayload(organizationId, 'CP-01', { branchEntityTypeId: crusherPlantId, branchName: 'Main Crusher Plant' }),
    );
    expect(secondBranch.status).toBe(201);
    expect(secondBranch.body.data.branch.branchEntityTypeName).toBe('Crusher Plant');

    const listAfterSecond = await agent.get('/api/v1/branches').query({ organizationId });
    expect(listAfterSecond.body.data.totalCount).toBe(2);

    // A duplicate branch code within the same organization is rejected.
    const dupCode = await agent.post('/api/v1/branches').send(validBranchPayload(organizationId, 'HO-01-RENAMED'));
    expect(dupCode.status).toBe(409);
    expect(dupCode.body.errors).toEqual(expect.arrayContaining([expect.objectContaining({ field: 'branchCode' })]));

    // A mismatched bank account confirmation number is rejected.
    const badConfirm = await agent
      .post('/api/v1/branches')
      .send(validBranchPayload(organizationId, 'BC-01', { bankAccounts: [bankAccountPayload({ confirmAccountNumber: '00000000000' })] }));
    expect(badConfirm.status).toBe(422);
    expect(badConfirm.body.errors).toEqual(expect.arrayContaining([expect.objectContaining({ field: 'bankAccounts.0.confirmAccountNumber' })]));

    // More than one primary bank account for the same currency+purpose on one branch is rejected.
    const dupPrimaryAccount = await agent.post('/api/v1/branches').send(
      validBranchPayload(organizationId, 'DA-01', {
        bankAccounts: [
          bankAccountPayload({ isPrimaryAccount: true, accountNumber: '00111111111', confirmAccountNumber: '00111111111' }),
          bankAccountPayload({ isPrimaryAccount: true, accountNumber: '00222222222', confirmAccountNumber: '00222222222' }),
        ],
      }),
    );
    expect(dupPrimaryAccount.status).toBe(422);
    expect(dupPrimaryAccount.body.errors).toEqual(expect.arrayContaining([expect.objectContaining({ field: 'bankAccounts.1.isPrimaryAccount' })]));

    // A state that does not belong to the selected country is rejected.
    const badStatePayload = validBranchPayload(organizationId, 'BS-01', {
      addresses: [{ addressLine1: 'No. 1, Mount Road', countryCode: 'US', stateId: tnStateId, city: 'Chennai', postalCode: '600002' }],
    });
    const badState = await agent.post('/api/v1/branches').send(badStatePayload);
    expect(badState.status).toBe(422);
    expect(badState.body.errors).toEqual(expect.arrayContaining([expect.objectContaining({ field: 'addresses.0.stateId' })]));

    // A non-numeric branch id is rejected by path/body param validation before hitting the DB.
    expect((await agent.get('/api/v1/branches/not-a-number/view')).status).toBe(422);
    expect((await agent.put('/api/v1/branches/not-a-number').send(validBranchPayload(organizationId, 'BADID-01'))).status).toBe(422);

    // A branch cannot be created while its parent organization is inactive; restore afterwards so
    // this doesn't affect any later assertions reusing the same organization.
    await pool.query(`UPDATE organizations SET organization_status = 'inactive' WHERE id = $1`, [organizationId]);
    const inactiveOrgAttempt = await agent.post('/api/v1/branches').send(validBranchPayload(organizationId, 'IO-01'));
    expect(inactiveOrgAttempt.status).toBe(422);
    expect(inactiveOrgAttempt.body.errors).toEqual(expect.arrayContaining([expect.objectContaining({ field: 'organizationId' })]));
    await pool.query(`UPDATE organizations SET organization_status = 'active' WHERE id = $1`, [organizationId]);

    // Marking a new branch as primary replaces the existing primary branch.
    const newPrimary = await agent.post('/api/v1/branches').send(validBranchPayload(organizationId, 'PRI-02', { isPrimaryBranch: true }));
    expect(newPrimary.status).toBe(201);
    expect(newPrimary.body.data.branch.isPrimaryBranch).toBe(true);

    const originalPrimaryAfter = await agent.get(`/api/v1/branches/${branchId}/view`);
    expect(originalPrimaryAfter.body.data.branch.isPrimaryBranch).toBe(false);
  });

  it('enforces organization access scope and parent-branch hierarchy rules', async () => {
    if (!databaseAvailable) return;

    const ownerA = await registerLoginAndSetUpOrganization('parenta', 'BR-PARENTA');
    const ownerB = await registerLoginAndSetUpOrganization('parentb', 'BR-PARENTB');

    // ownerB cannot create a branch under ownerA's organization.
    const crossOrgCreate = await ownerB.agent.post('/api/v1/branches').send(validBranchPayload(ownerA.organizationId, 'ST-01'));
    expect(crossOrgCreate.status).toBe(404);

    const foreignParent = await ownerB.agent.post('/api/v1/branches').send(validBranchPayload(ownerB.organizationId, 'FOREIGN-01'));
    expect(foreignParent.status).toBe(201);

    // A parent branch must belong to the same organization.
    const crossOrgParent = await ownerA.agent
      .post('/api/v1/branches')
      .send(validBranchPayload(ownerA.organizationId, 'CHILD-01', { parentBranchId: foreignParent.body.data.branch.id }));
    expect(crossOrgParent.status).toBe(422);
    expect(crossOrgParent.body.errors).toEqual(expect.arrayContaining([expect.objectContaining({ field: 'parentBranchId' })]));

    // A parent branch must be active.
    const inactiveParent = await ownerA.agent.post('/api/v1/branches').send(validBranchPayload(ownerA.organizationId, 'INACTIVE-PARENT'));
    expect(inactiveParent.status).toBe(201);
    const inactiveParentId = inactiveParent.body.data.branch.id;
    await ownerA.agent.patch(`/api/v1/branches/${inactiveParentId}/status`).send({ branchStatus: 'inactive' });

    const inactiveParentAttempt = await ownerA.agent
      .post('/api/v1/branches')
      .send(validBranchPayload(ownerA.organizationId, 'CHILD-02', { parentBranchId: inactiveParentId }));
    expect(inactiveParentAttempt.status).toBe(422);
    expect(inactiveParentAttempt.body.errors).toEqual(expect.arrayContaining([expect.objectContaining({ field: 'parentBranchId' })]));

    // A valid parent assignment succeeds...
    const parentBranch = await ownerA.agent.post('/api/v1/branches').send(validBranchPayload(ownerA.organizationId, 'PARENT-OK'));
    expect(parentBranch.status).toBe(201);
    const parentId = parentBranch.body.data.branch.id;

    const childBranch = await ownerA.agent
      .post('/api/v1/branches')
      .send(validBranchPayload(ownerA.organizationId, 'CHILD-OK', { parentBranchId: parentId }));
    expect(childBranch.status).toBe(201);
    const childId = childBranch.body.data.branch.id;

    // ...but making the parent branch a child of its own child would create a circular hierarchy.
    const circularAttempt = await ownerA.agent
      .put(`/api/v1/branches/${parentId}`)
      .send(validBranchPayload(ownerA.organizationId, 'PARENT-OK', { parentBranchId: childId }));
    expect(circularAttempt.status).toBe(422);
    expect(circularAttempt.body.errors).toEqual(expect.arrayContaining([expect.objectContaining({ field: 'parentBranchId' })]));

    const parentOptionsResponse = await ownerA.agent.get('/api/v1/branches/parent-options').query({ organizationId: ownerA.organizationId });
    expect(parentOptionsResponse.status).toBe(200);
    expect(parentOptionsResponse.body.data.branches.map((branch: { branchCode: string }) => branch.branchCode)).toEqual(
      expect.arrayContaining(['PARENT-OK']),
    );
  });

  // The GSTIN fixtures below are generated from scratch with the published checksum algorithm
  // (not copied from a real, possibly-wrong "example" GSTIN found online) - see the sibling unit
  // test (tests/unit/indian-tax-id.validator.test.ts) for the same approach applied in isolation.
  // '33' is Tamil Nadu's GST state code (seeded by migration 040); 'ABCPE1234F' is a structurally
  // valid PAN whose 4th character ('P') is the "Individual" holder category.
  const VALID_PAN = 'ABCPE1234F';
  const VALID_GSTIN = '33ABCPE1234F1ZI';
  const VALID_TAN = 'ABCD12345E';
  // Distinct, structurally-valid PANs (also category 'P', Individual) used by cases that create
  // their own branch(es) and must not collide with VALID_PAN's use in the "accepts a valid
  // combination" case above, since duplicate-PAN detection is scoped per organization and all
  // cases in this describe block share one organization.
  const DUPLICATE_TEST_PAN = 'ZZZPZ9999Z';
  const MISMATCH_TEST_PAN = 'MNOPQ6666T';

  describe('Indian GSTIN/PAN/TAN validation', () => {
    // Shared across every case in this describe block rather than registering once per case - the
    // register endpoint is rate-limited to 5 attempts per 15 minutes for this whole test file (see
    // the comment on registerAndLogin above), and the existing suite above already uses 3 of them.
    let agent: Awaited<ReturnType<typeof registerLoginAndSetUpOrganization>>['agent'];
    let organizationId: string;

    beforeAll(async () => {
      if (!databaseAvailable) return;
      ({ agent, organizationId } = await registerLoginAndSetUpOrganization('indtax', 'BR-INDTAX'));
    });

    it('accepts a valid GSTIN+PAN+TAN combination, normalizes to uppercase, and raises no warnings when Nature of Entity matches the PAN category', async () => {
      if (!databaseAvailable) return;

      const createResponse = await agent.post('/api/v1/branches').send(
        validBranchPayload(organizationId, 'TAX-01', {
          entityNatureId: individualEntityNatureId,
          taxRegistrations: [
            { taxTypeId: panTaxTypeId, registrationNumber: VALID_PAN.toLowerCase() },
            { taxTypeId: gstTaxTypeId, registrationNumber: `  ${VALID_GSTIN.toLowerCase()}  ` },
            { taxTypeId: tanTaxTypeId, registrationNumber: VALID_TAN.toLowerCase() },
          ],
        }),
      );
      expect(createResponse.status).toBe(201);
      expect(createResponse.body.meta).toBeNull();
      const branchId: string = createResponse.body.data.branch.id;

      const editResponse = await agent.get(`/api/v1/branches/${branchId}/edit`);
      const registrations: Array<{ taxTypeId: string; registrationNumber: string }> = editResponse.body.data.branch.taxRegistrations;
      expect(registrations.find((tax) => tax.taxTypeId === panTaxTypeId)?.registrationNumber).toBe(VALID_PAN);
      expect(registrations.find((tax) => tax.taxTypeId === gstTaxTypeId)?.registrationNumber).toBe(VALID_GSTIN);
      expect(registrations.find((tax) => tax.taxTypeId === tanTaxTypeId)?.registrationNumber).toBe(VALID_TAN);
    });

    it('rejects a GSTIN with the wrong length', async () => {
      if (!databaseAvailable) return;

      const response = await agent.post('/api/v1/branches').send(
        validBranchPayload(organizationId, 'TAX-02', {
          taxRegistrations: [{ taxTypeId: gstTaxTypeId, registrationNumber: VALID_GSTIN.slice(0, 14) }],
        }),
      );
      expect(response.status).toBe(422);
      expect(response.body.errors).toEqual(
        expect.arrayContaining([expect.objectContaining({ field: 'taxRegistrations.0.registrationNumber' })]),
      );
    });

    it('rejects a GSTIN with an invalid checksum digit', async () => {
      if (!databaseAvailable) return;

      const corruptedChecksum = VALID_GSTIN.slice(0, 14) + (VALID_GSTIN[14] === 'A' ? 'B' : 'A');
      const response = await agent.post('/api/v1/branches').send(
        validBranchPayload(organizationId, 'TAX-03', {
          taxRegistrations: [{ taxTypeId: gstTaxTypeId, registrationNumber: corruptedChecksum }],
        }),
      );
      expect(response.status).toBe(422);
      expect(response.body.errors).toEqual(
        expect.arrayContaining([
          expect.objectContaining({ field: 'taxRegistrations.0.registrationNumber', message: expect.stringContaining('checksum') }),
        ]),
      );
    });

    it('rejects a GSTIN whose first two characters are not a recognized GST state code', async () => {
      if (!databaseAvailable) return;

      // '00' is not seeded by migration 040 (valid codes are 01-24, 26-38 and 97).
      const unrecognizedStateGstin = '00' + VALID_GSTIN.slice(2);
      const response = await agent.post('/api/v1/branches').send(
        validBranchPayload(organizationId, 'TAX-04', {
          taxRegistrations: [{ taxTypeId: gstTaxTypeId, registrationNumber: unrecognizedStateGstin }],
        }),
      );
      expect(response.status).toBe(422);
      expect(response.body.errors).toEqual(
        expect.arrayContaining([
          expect.objectContaining({ field: 'taxRegistrations.0.registrationNumber', message: expect.stringContaining('state code') }),
        ]),
      );
    });

    it("rejects a GSTIN whose embedded PAN (characters 3-12) does not match the branch's separately entered PAN", async () => {
      if (!databaseAvailable) return;

      const response = await agent.post('/api/v1/branches').send(
        validBranchPayload(organizationId, 'TAX-05', {
          taxRegistrations: [
            { taxTypeId: panTaxTypeId, registrationNumber: 'ZZZHE9999Z' },
            { taxTypeId: gstTaxTypeId, registrationNumber: VALID_GSTIN },
          ],
        }),
      );
      expect(response.status).toBe(422);
      expect(response.body.errors).toEqual(
        expect.arrayContaining([
          expect.objectContaining({ field: 'taxRegistrations.1.registrationNumber', message: expect.stringContaining('embedded PAN') }),
        ]),
      );
    });

    it('rejects a PAN with an unrecognized 4th-character holder category', async () => {
      if (!databaseAvailable) return;

      // 'X' is not one of the ten government-defined PAN holder category letters.
      const response = await agent.post('/api/v1/branches').send(
        validBranchPayload(organizationId, 'TAX-06', {
          taxRegistrations: [{ taxTypeId: panTaxTypeId, registrationNumber: 'ABCXE1234F' }],
        }),
      );
      expect(response.status).toBe(422);
      expect(response.body.errors).toEqual(
        expect.arrayContaining([
          expect.objectContaining({ field: 'taxRegistrations.0.registrationNumber', message: expect.stringContaining('holder category') }),
        ]),
      );
    });

    it('rejects a PAN with the wrong length', async () => {
      if (!databaseAvailable) return;

      const response = await agent.post('/api/v1/branches').send(
        validBranchPayload(organizationId, 'TAX-07', {
          taxRegistrations: [{ taxTypeId: panTaxTypeId, registrationNumber: VALID_PAN.slice(0, 9) }],
        }),
      );
      expect(response.status).toBe(422);
      expect(response.body.errors).toEqual(
        expect.arrayContaining([expect.objectContaining({ field: 'taxRegistrations.0.registrationNumber' })]),
      );
    });

    it('rejects a TAN with the wrong length', async () => {
      if (!databaseAvailable) return;

      const response = await agent.post('/api/v1/branches').send(
        validBranchPayload(organizationId, 'TAX-08', {
          taxRegistrations: [{ taxTypeId: tanTaxTypeId, registrationNumber: VALID_TAN.slice(0, 9) }],
        }),
      );
      expect(response.status).toBe(422);
      expect(response.body.errors).toEqual(
        expect.arrayContaining([expect.objectContaining({ field: 'taxRegistrations.0.registrationNumber' })]),
      );
    });

    it('rejects a PAN that is already registered for another branch in the same organization', async () => {
      if (!databaseAvailable) return;

      const first = await agent.post('/api/v1/branches').send(
        validBranchPayload(organizationId, 'TAX-09-A', {
          taxRegistrations: [{ taxTypeId: panTaxTypeId, registrationNumber: DUPLICATE_TEST_PAN }],
        }),
      );
      expect(first.status).toBe(201);

      const duplicate = await agent.post('/api/v1/branches').send(
        validBranchPayload(organizationId, 'TAX-09-B', {
          branchName: 'A Different Branch',
          taxRegistrations: [{ taxTypeId: panTaxTypeId, registrationNumber: DUPLICATE_TEST_PAN.toLowerCase() }],
        }),
      );
      expect(duplicate.status).toBe(422);
      expect(duplicate.body.errors).toEqual(
        expect.arrayContaining([
          expect.objectContaining({ field: 'taxRegistrations.0.registrationNumber', message: expect.stringContaining('already registered') }),
        ]),
      );

      // The same PAN is allowed again once the first branch's own record is excluded, i.e. when
      // editing that same branch rather than creating a new one.
      const firstBranchId: string = first.body.data.branch.id;
      const selfUpdate = await agent.put(`/api/v1/branches/${firstBranchId}`).send(
        validBranchPayload(organizationId, 'TAX-09-A', {
          taxRegistrations: [{ taxTypeId: panTaxTypeId, registrationNumber: DUPLICATE_TEST_PAN }],
        }),
      );
      expect(selfUpdate.status).toBe(200);
    });

    it("warns, without blocking the save, when the PAN holder category does not match the declared Nature of Entity", async () => {
      if (!databaseAvailable) return;

      // MISMATCH_TEST_PAN's category ('P') is Individual, but the declared Nature of Entity here is Company.
      const response = await agent.post('/api/v1/branches').send(
        validBranchPayload(organizationId, 'TAX-10', {
          entityNatureId: companyEntityNatureId,
          taxRegistrations: [{ taxTypeId: panTaxTypeId, registrationNumber: MISMATCH_TEST_PAN }],
        }),
      );
      expect(response.status).toBe(201);
      expect(response.body.meta.warnings).toEqual([expect.stringContaining('Nature of Entity')]);
    });
  });
});
