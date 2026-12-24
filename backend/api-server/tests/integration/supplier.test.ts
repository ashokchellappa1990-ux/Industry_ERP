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
let sparePartsSupplierTypeId = '';
let net30PaymentTermsId = '';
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
  const email = `supplier-${suffix}-${randomUUID().slice(0, 8)}@erp-platform.local`;
  const password = 'CorrectHorseBattery1!';

  const registerResponse = await agent.post('/api/v1/auth/register').send({
    username: `supplier${suffix}${randomUUID().slice(0, 6)}`,
    fullName: `Supplier Test ${suffix}`,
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

function validSupplierPayload(organizationId: string, supplierCode: string, overrides: Record<string, unknown> = {}) {
  return {
    organizationId,
    supplierTypeId: rawMaterialSupplierTypeId,
    supplierName: 'Southern Stone Suppliers',
    supplierCode,
    addresses: [
      {
        addressLine1: 'No. 5, Quarry Road',
        countryCode: 'IN',
        stateId: tnStateId,
        city: 'Chennai',
      },
    ],
    contacts: [],
    taxRegistrations: [],
    bankAccounts: [],
    ...overrides,
  };
}

function bankAccountPayload(overrides: Record<string, unknown> = {}) {
  return {
    bankName: 'State Bank of India',
    bankBranchName: 'Mount Road Branch',
    accountHolderName: 'Southern Stone Suppliers',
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
      pool.query<{ id: string }>(`SELECT id FROM common_masters WHERE master_type = 'SUPPLIER_TYPE' AND master_code = 'RAW_MATERIAL'`),
      pool.query<{ id: string }>(`SELECT id FROM common_masters WHERE master_type = 'SUPPLIER_TYPE' AND master_code = 'SPARE_PARTS'`),
      pool.query<{ id: string }>(`SELECT id FROM common_masters WHERE master_type = 'PAYMENT_TERMS' AND master_code = 'NET_30'`),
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
    rawMaterialSupplierTypeId = lookups[5].rows[0].id;
    sparePartsSupplierTypeId = lookups[6].rows[0].id;
    net30PaymentTermsId = lookups[7].rows[0].id;
    savingsAccountTypeId = lookups[8].rows[0].id;
    generalOperationsPurposeId = lookups[9].rows[0].id;
    gstTaxTypeId = lookups[10].rows[0].id;
    panTaxTypeId = lookups[11].rows[0].id;
    tanTaxTypeId = lookups[12].rows[0].id;
    individualEntityNatureId = lookups[13].rows[0].id;
    companyEntityNatureId = lookups[14].rows[0].id;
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
        // transport_companies must go first - it holds the FK to the linked supplier row that
        // "transport company is also a supplier" creates underneath it.
        await pool.query(`DELETE FROM transport_companies WHERE organization_id = ANY($1::bigint[])`, [orgIds]);
        await pool.query(`DELETE FROM bank_accounts WHERE supplier_id IN (SELECT id FROM suppliers WHERE organization_id = ANY($1::bigint[]))`, [
          orgIds,
        ]);
        await pool.query(`DELETE FROM suppliers WHERE organization_id = ANY($1::bigint[])`, [orgIds]);
        await pool.query(`DELETE FROM bank_accounts WHERE branch_id IN (SELECT id FROM branches WHERE organization_id = ANY($1::bigint[]))`, [
          orgIds,
        ]);
        await pool.query(`DELETE FROM branches WHERE organization_id = ANY($1::bigint[])`, [orgIds]);
        // addresses/contacts/tax_registrations rows for these suppliers, branches and organizations
        // cascade automatically when the owning rows are deleted above/below.
      }
      await pool.query(`DELETE FROM organizations WHERE tenant_id = ANY($1::bigint[])`, [tenantIds]);
      await pool.query(`DELETE FROM tenants WHERE id = ANY($1::bigint[])`, [tenantIds]);
    }

    await pool.query(`DELETE FROM user_credentials WHERE user_id = ANY($1::bigint[])`, [testUserIds]);
    await pool.query(`DELETE FROM users WHERE id = ANY($1::bigint[])`, [testUserIds]);
  }
  await closePool();
});

describe('Supplier Master module (requires a reachable PostgreSQL database)', () => {
  it('rejects supplier creation without an authenticated session', async () => {
    if (!databaseAvailable) {
      console.warn('Skipping: no reachable PostgreSQL database for integration tests');
      return;
    }

    const response = await request(app).post('/api/v1/suppliers').send(validSupplierPayload('1', 'NOAUTH'));
    expect(response.status).toBe(401);
  });

  it('rejects anonymous access to the supplier list and summary', async () => {
    if (!databaseAvailable) return;

    expect((await request(app).get('/api/v1/suppliers')).status).toBe(401);
    expect((await request(app).get('/api/v1/suppliers/summary')).status).toBe(401);
  });

  it('creates, lists, views, edits, updates status, and enforces supplier-level validation rules', async () => {
    if (!databaseAvailable) return;

    const { agent, organizationId } = await registerLoginAndSetUpOrganization('happy', 'SUP-HAPPY');

    const beforeSummary = await agent.get('/api/v1/suppliers/summary');
    expect(beforeSummary.body.data.summary).toEqual({ total: 0, active: 0, inactive: 0 });

    // Org-wide supplier (no branchId) with one primary bank account and tax/payment-terms info.
    const createResponse = await agent.post('/api/v1/suppliers').send(
      validSupplierPayload(organizationId, 'SUP-01', {
        paymentTermsId: net30PaymentTermsId,
        creditPeriodDays: 30,
        currencyCode: 'INR',
        bankAccounts: [bankAccountPayload({ isPrimaryAccount: true })],
      }),
    );
    expect(createResponse.status).toBe(201);
    const created = createResponse.body.data.supplier;
    expect(created.supplierCode).toBe('SUP-01');
    expect(created.supplierTypeName).toBe('Raw Material');
    expect(created.countryName).toBeTruthy();
    expect(created.stateName).toBeTruthy();
    expect(created.organizationName).toBeTruthy();
    expect(created.branchId).toBeNull();
    expect(created.branchName).toBeNull();

    const supplierId: string = created.id;

    const afterSummary = await agent.get('/api/v1/suppliers/summary');
    expect(afterSummary.body.data.summary).toEqual({ total: 1, active: 1, inactive: 0 });

    const listResponse = await agent.get('/api/v1/suppliers').query({ search: 'SUP-01' });
    expect(listResponse.status).toBe(200);
    expect(listResponse.body.data.items).toHaveLength(1);
    expect(listResponse.body.data.totalCount).toBe(1);
    expect(listResponse.body.data.items[0].supplierCode).toBe('SUP-01');

    const today = new Date().toISOString().slice(0, 10);
    const matchingDateRange = await agent.get('/api/v1/suppliers').query({ search: 'SUP-01', createdAtFrom: today, createdAtTo: today });
    expect(matchingDateRange.status).toBe(200);
    expect(matchingDateRange.body.data.totalCount).toBe(1);

    const nonMatchingDateRange = await agent.get('/api/v1/suppliers').query({ search: 'SUP-01', createdAtFrom: '2099-01-01' });
    expect(nonMatchingDateRange.status).toBe(200);
    expect(nonMatchingDateRange.body.data.totalCount).toBe(0);

    const viewResponse = await agent.get(`/api/v1/suppliers/${supplierId}/view`);
    expect(viewResponse.status).toBe(200);
    const viewDetail = viewResponse.body.data.supplier;
    expect(viewDetail.supplierCode).toBe('SUP-01');
    expect(viewDetail.supplierTypeName).toBe('Raw Material');
    expect(viewDetail.paymentTermsName).toBe('Net 30');
    expect(viewDetail.branchName).toBeNull();
    expect(viewDetail.addresses).toHaveLength(1);
    expect(viewDetail.addresses[0].countryName).toBeTruthy();
    expect(viewDetail.addresses[0].stateName).toBeTruthy();
    expect(viewDetail.contacts).toHaveLength(0);
    expect(viewDetail.bankAccounts).toHaveLength(1);
    expect(viewDetail.bankAccounts[0].maskedAccountNumber).toBe('\u2022\u2022\u2022\u2022 6789');
    expect(viewDetail.bankAccounts[0].maskedAccountNumber).not.toContain('00123456789');

    const editResponse = await agent.get(`/api/v1/suppliers/${supplierId}/edit`);
    expect(editResponse.status).toBe(200);
    const editDetail = editResponse.body.data.supplier;
    expect(editDetail.supplierCode).toBe('SUP-01');
    expect(editDetail.bankAccounts).toHaveLength(1);
    // The edit form needs the real account number to pre-fill, unlike the view/list screens.
    expect(editDetail.bankAccounts[0].accountNumber).toBe('00123456789');

    const updateResponse = await agent.put(`/api/v1/suppliers/${supplierId}`).send(
      validSupplierPayload(organizationId, 'SUP-01-RENAMED', {
        supplierName: 'Southern Stone Suppliers Renamed',
        bankAccounts: [bankAccountPayload({ isPrimaryAccount: true, accountNumber: '00987654321', confirmAccountNumber: '00987654321' })],
      }),
    );
    expect(updateResponse.status).toBe(200);
    expect(updateResponse.body.data.supplier.supplierCode).toBe('SUP-01-RENAMED');

    const updatedEdit = await agent.get(`/api/v1/suppliers/${supplierId}/edit`);
    expect(updatedEdit.body.data.supplier.supplierName).toBe('Southern Stone Suppliers Renamed');
    expect(updatedEdit.body.data.supplier.bankAccounts).toHaveLength(1);
    expect(updatedEdit.body.data.supplier.bankAccounts[0].accountNumber).toBe('00987654321');

    const deactivateResponse = await agent.patch(`/api/v1/suppliers/${supplierId}/status`).send({ supplierStatus: 'inactive' });
    expect(deactivateResponse.status).toBe(200);
    expect(deactivateResponse.body.data.supplier.supplierStatus).toBe('inactive');

    const summaryAfterDeactivate = await agent.get('/api/v1/suppliers/summary');
    expect(summaryAfterDeactivate.body.data.summary).toEqual({ total: 1, active: 0, inactive: 1 });

    const reactivateResponse = await agent.patch(`/api/v1/suppliers/${supplierId}/status`).send({ supplierStatus: 'active' });
    expect(reactivateResponse.status).toBe(200);
    expect(reactivateResponse.body.data.supplier.supplierStatus).toBe('active');

    // A second, branch-scoped supplier under the same organization.
    const branchId = await createBranch(agent, organizationId, 'SUP-BR-01');
    const branchScopedSupplier = await agent.post('/api/v1/suppliers').send(
      validSupplierPayload(organizationId, 'SUP-02', { branchId, supplierTypeId: sparePartsSupplierTypeId, supplierName: 'Local Spares Supplier' }),
    );
    expect(branchScopedSupplier.status).toBe(201);
    expect(branchScopedSupplier.body.data.supplier.branchId).toBe(branchId);
    expect(branchScopedSupplier.body.data.supplier.supplierTypeName).toBe('Spare Parts');

    const listAfterSecond = await agent.get('/api/v1/suppliers').query({ organizationId });
    expect(listAfterSecond.body.data.totalCount).toBe(2);

    // Scope filter: 'organization' returns only org-wide suppliers, 'branch' returns only branch-scoped ones.
    const orgScopeList = await agent.get('/api/v1/suppliers').query({ organizationId, supplierScope: 'organization' });
    expect(orgScopeList.body.data.items.map((item: { supplierCode: string }) => item.supplierCode)).toEqual(['SUP-01-RENAMED']);

    const branchScopeList = await agent.get('/api/v1/suppliers').query({ organizationId, supplierScope: 'branch' });
    expect(branchScopeList.body.data.items.map((item: { supplierCode: string }) => item.supplierCode)).toEqual(['SUP-02']);

    // A duplicate supplier code within the same organization is rejected, regardless of scope.
    const dupCode = await agent.post('/api/v1/suppliers').send(validSupplierPayload(organizationId, 'SUP-01-RENAMED'));
    expect(dupCode.status).toBe(409);
    expect(dupCode.body.errors).toEqual(expect.arrayContaining([expect.objectContaining({ field: 'supplierCode' })]));

    // A mismatched bank account confirmation number is rejected.
    const badConfirm = await agent
      .post('/api/v1/suppliers')
      .send(validSupplierPayload(organizationId, 'BC-01', { bankAccounts: [bankAccountPayload({ confirmAccountNumber: '00000000000' })] }));
    expect(badConfirm.status).toBe(422);
    expect(badConfirm.body.errors).toEqual(expect.arrayContaining([expect.objectContaining({ field: 'bankAccounts.0.confirmAccountNumber' })]));

    // More than one primary bank account for the same currency+purpose on one supplier is rejected.
    const dupPrimaryAccount = await agent.post('/api/v1/suppliers').send(
      validSupplierPayload(organizationId, 'DA-01', {
        bankAccounts: [
          bankAccountPayload({ isPrimaryAccount: true, accountNumber: '00111111111', confirmAccountNumber: '00111111111' }),
          bankAccountPayload({ isPrimaryAccount: true, accountNumber: '00222222222', confirmAccountNumber: '00222222222' }),
        ],
      }),
    );
    expect(dupPrimaryAccount.status).toBe(422);
    expect(dupPrimaryAccount.body.errors).toEqual(expect.arrayContaining([expect.objectContaining({ field: 'bankAccounts.1.isPrimaryAccount' })]));

    // A state that does not belong to the selected country is rejected.
    const badState = await agent.post('/api/v1/suppliers').send(
      validSupplierPayload(organizationId, 'BS-01', {
        addresses: [{ addressLine1: 'No. 5, Quarry Road', countryCode: 'US', stateId: tnStateId, city: 'Chennai' }],
      }),
    );
    expect(badState.status).toBe(422);
    expect(badState.body.errors).toEqual(expect.arrayContaining([expect.objectContaining({ field: 'addresses.0.stateId' })]));

    // A non-numeric supplier id is rejected by path/body param validation before hitting the DB.
    expect((await agent.get('/api/v1/suppliers/not-a-number/view')).status).toBe(422);
    expect((await agent.put('/api/v1/suppliers/not-a-number').send(validSupplierPayload(organizationId, 'BADID-01'))).status).toBe(422);

    // A supplier cannot be created while its parent organization is inactive; restore afterwards so
    // this doesn't affect any later assertions reusing the same organization.
    await pool.query(`UPDATE organizations SET organization_status = 'inactive' WHERE id = $1`, [organizationId]);
    const inactiveOrgAttempt = await agent.post('/api/v1/suppliers').send(validSupplierPayload(organizationId, 'IO-01'));
    expect(inactiveOrgAttempt.status).toBe(422);
    expect(inactiveOrgAttempt.body.errors).toEqual(expect.arrayContaining([expect.objectContaining({ field: 'organizationId' })]));
    await pool.query(`UPDATE organizations SET organization_status = 'active' WHERE id = $1`, [organizationId]);
  });

  it('enforces organization access scope and branch-association rules', async () => {
    if (!databaseAvailable) return;

    const ownerA = await registerLoginAndSetUpOrganization('owna', 'SUP-OWNA');
    const ownerB = await registerLoginAndSetUpOrganization('ownb', 'SUP-OWNB');

    // ownerB cannot create a supplier under ownerA's organization.
    const crossOrgCreate = await ownerB.agent.post('/api/v1/suppliers').send(validSupplierPayload(ownerA.organizationId, 'ST-01'));
    expect(crossOrgCreate.status).toBe(404);

    const foreignBranchId = await createBranch(ownerB.agent, ownerB.organizationId, 'FOREIGN-BR-01');

    // A branch association must belong to the same organization.
    const crossOrgBranch = await ownerA.agent
      .post('/api/v1/suppliers')
      .send(validSupplierPayload(ownerA.organizationId, 'CROSS-BR-01', { branchId: foreignBranchId }));
    expect(crossOrgBranch.status).toBe(422);
    expect(crossOrgBranch.body.errors).toEqual(expect.arrayContaining([expect.objectContaining({ field: 'branchId' })]));

    // A branch association must be active.
    const ownerABranchId = await createBranch(ownerA.agent, ownerA.organizationId, 'INACTIVE-BR-01');
    await ownerA.agent.patch(`/api/v1/branches/${ownerABranchId}/status`).send({ branchStatus: 'inactive' });

    const inactiveBranchAttempt = await ownerA.agent
      .post('/api/v1/suppliers')
      .send(validSupplierPayload(ownerA.organizationId, 'INACTIVE-BR-SUP-01', { branchId: ownerABranchId }));
    expect(inactiveBranchAttempt.status).toBe(422);
    expect(inactiveBranchAttempt.body.errors).toEqual(expect.arrayContaining([expect.objectContaining({ field: 'branchId' })]));

    // A valid branch association succeeds.
    const activeBranchId = await createBranch(ownerA.agent, ownerA.organizationId, 'ACTIVE-BR-01');
    const validBranchSupplier = await ownerA.agent
      .post('/api/v1/suppliers')
      .send(validSupplierPayload(ownerA.organizationId, 'VALID-BR-SUP-01', { branchId: activeBranchId }));
    expect(validBranchSupplier.status).toBe(201);
    expect(validBranchSupplier.body.data.supplier.branchId).toBe(activeBranchId);
  });

  it("excludes a Transport Company's own auto-created linked supplier from the list when excludeTransportLinked is set", async () => {
    if (!databaseAvailable) return;

    const { agent, organizationId } = await registerLoginAndSetUpOrganization('tcolink', 'SUP-TCOLINK');

    const transportCompanyResponse = await agent.post('/api/v1/transport-companies').send({
      organizationId,
      transportCompanyCode: 'TCO-SUP-01',
      transportCompanyName: 'Southern Freight Movers',
      gstin: '33ABCPE1234F1ZI',
      addresses: [
        {
          addressLine1: 'No. 7, Transport Nagar',
          countryCode: 'IN',
          stateId: tnStateId,
          city: 'Chennai',
          postalCode: '600001',
        },
      ],
      contacts: [{ contactPerson: 'Ravi Shankar', mobileNumber: '+919876512345' }],
    });
    expect(transportCompanyResponse.status).toBe(201);

    const realSupplierResponse = await agent.post('/api/v1/suppliers').send(validSupplierPayload(organizationId, 'SUP-TCOLINK-REAL'));
    expect(realSupplierResponse.status).toBe(201);

    const unfiltered = await agent.get('/api/v1/suppliers').query({ organizationId, pageSize: 50 });
    expect(unfiltered.status).toBe(200);
    const unfilteredNames = unfiltered.body.data.items.map((item: { supplierName: string }) => item.supplierName);
    expect(unfilteredNames).toContain('Southern Freight Movers');
    expect(unfilteredNames).toContain('Southern Stone Suppliers');

    const filtered = await agent.get('/api/v1/suppliers').query({ organizationId, pageSize: 50, excludeTransportLinked: 'true' });
    expect(filtered.status).toBe(200);
    const filteredNames = filtered.body.data.items.map((item: { supplierName: string }) => item.supplierName);
    expect(filteredNames).not.toContain('Southern Freight Movers');
    expect(filteredNames).toContain('Southern Stone Suppliers');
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
  // their own supplier(s) and must not collide with VALID_PAN's use in the "accepts a valid
  // combination" case above, since duplicate-PAN detection is scoped per organization and all
  // cases in this describe block share one organization.
  const DUPLICATE_TEST_PAN = 'ZZZPZ9999Z';
  const MISMATCH_TEST_PAN = 'MNOPQ6666T';

  describe('Indian GSTIN/PAN/TAN validation', () => {
    // Shared across every case in this describe block rather than registering once per case - the
    // register endpoint is rate-limited to 5 attempts per 15 minutes for this whole test file (see
    // the comment on registerAndLogin above), and the existing suite above already uses 3 of them.
    // Duplicate-PAN-within-organization detection is scoped per organization, so each case below
    // uses its own distinct, structurally-valid PAN unless it is specifically testing that duplicate
    // detection, to avoid cases tripping over each other's fixtures.
    let agent: Awaited<ReturnType<typeof registerLoginAndSetUpOrganization>>['agent'];
    let organizationId: string;

    beforeAll(async () => {
      if (!databaseAvailable) return;
      ({ agent, organizationId } = await registerLoginAndSetUpOrganization('indtax', 'SUP-INDTAX'));
    });

    it('accepts a valid GSTIN+PAN+TAN combination, normalizes to uppercase, and raises no warnings when Nature of Entity matches the PAN category', async () => {
      if (!databaseAvailable) return;

      const createResponse = await agent.post('/api/v1/suppliers').send(
        validSupplierPayload(organizationId, 'TAX-01', {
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
      const supplierId: string = createResponse.body.data.supplier.id;

      const editResponse = await agent.get(`/api/v1/suppliers/${supplierId}/edit`);
      const registrations: Array<{ taxTypeId: string; registrationNumber: string }> = editResponse.body.data.supplier.taxRegistrations;
      expect(registrations.find((tax) => tax.taxTypeId === panTaxTypeId)?.registrationNumber).toBe(VALID_PAN);
      expect(registrations.find((tax) => tax.taxTypeId === gstTaxTypeId)?.registrationNumber).toBe(VALID_GSTIN);
      expect(registrations.find((tax) => tax.taxTypeId === tanTaxTypeId)?.registrationNumber).toBe(VALID_TAN);
    });

    it('rejects a GSTIN with the wrong length', async () => {
      if (!databaseAvailable) return;

      const response = await agent.post('/api/v1/suppliers').send(
        validSupplierPayload(organizationId, 'TAX-02', {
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
      const response = await agent.post('/api/v1/suppliers').send(
        validSupplierPayload(organizationId, 'TAX-03', {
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
      const response = await agent.post('/api/v1/suppliers').send(
        validSupplierPayload(organizationId, 'TAX-04', {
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

    it("rejects a GSTIN whose embedded PAN (characters 3-12) does not match the supplier's separately entered PAN", async () => {
      if (!databaseAvailable) return;

      const response = await agent.post('/api/v1/suppliers').send(
        validSupplierPayload(organizationId, 'TAX-05', {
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
      const response = await agent.post('/api/v1/suppliers').send(
        validSupplierPayload(organizationId, 'TAX-06', {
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

      const response = await agent.post('/api/v1/suppliers').send(
        validSupplierPayload(organizationId, 'TAX-07', {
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

      const response = await agent.post('/api/v1/suppliers').send(
        validSupplierPayload(organizationId, 'TAX-08', {
          taxRegistrations: [{ taxTypeId: tanTaxTypeId, registrationNumber: VALID_TAN.slice(0, 9) }],
        }),
      );
      expect(response.status).toBe(422);
      expect(response.body.errors).toEqual(
        expect.arrayContaining([expect.objectContaining({ field: 'taxRegistrations.0.registrationNumber' })]),
      );
    });

    it('rejects a PAN that is already registered for another supplier in the same organization', async () => {
      if (!databaseAvailable) return;

      const first = await agent.post('/api/v1/suppliers').send(
        validSupplierPayload(organizationId, 'TAX-09-A', {
          taxRegistrations: [{ taxTypeId: panTaxTypeId, registrationNumber: DUPLICATE_TEST_PAN }],
        }),
      );
      expect(first.status).toBe(201);

      const duplicate = await agent.post('/api/v1/suppliers').send(
        validSupplierPayload(organizationId, 'TAX-09-B', {
          supplierName: 'A Different Supplier',
          taxRegistrations: [{ taxTypeId: panTaxTypeId, registrationNumber: DUPLICATE_TEST_PAN.toLowerCase() }],
        }),
      );
      expect(duplicate.status).toBe(422);
      expect(duplicate.body.errors).toEqual(
        expect.arrayContaining([
          expect.objectContaining({ field: 'taxRegistrations.0.registrationNumber', message: expect.stringContaining('already registered') }),
        ]),
      );

      // The same PAN is allowed again once the first supplier's own record is excluded, i.e. when
      // editing that same supplier rather than creating a new one.
      const firstSupplierId: string = first.body.data.supplier.id;
      const selfUpdate = await agent.put(`/api/v1/suppliers/${firstSupplierId}`).send(
        validSupplierPayload(organizationId, 'TAX-09-A', {
          taxRegistrations: [{ taxTypeId: panTaxTypeId, registrationNumber: DUPLICATE_TEST_PAN }],
        }),
      );
      expect(selfUpdate.status).toBe(200);
    });

    it("warns, without blocking the save, when the PAN holder category does not match the declared Nature of Entity", async () => {
      if (!databaseAvailable) return;

      // MISMATCH_TEST_PAN's category ('P') is Individual, but the declared Nature of Entity here is Company.
      const response = await agent.post('/api/v1/suppliers').send(
        validSupplierPayload(organizationId, 'TAX-10', {
          entityNatureId: companyEntityNatureId,
          taxRegistrations: [{ taxTypeId: panTaxTypeId, registrationNumber: MISMATCH_TEST_PAN }],
        }),
      );
      expect(response.status).toBe(201);
      expect(response.body.meta.warnings).toEqual([expect.stringContaining('Nature of Entity')]);
    });
  });
});
