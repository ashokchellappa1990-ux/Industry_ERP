import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { createApp } from '../../src/app';
import { checkDatabaseHealth, closePool, pool } from '../../src/core/database/pool/pool';
import { computeGstinChecksumChar } from '../../src/core/validators/indian-tax-id.validator';

const app = createApp();

// GSTIN fixtures generated from scratch with the published checksum algorithm (same convention
// as branch.test.ts/supplier.test.ts) - two Tamil Nadu (state 33) GSTINs for the intra-state
// (CGST+SGST) scenario, and one Karnataka (state 29) GSTIN for the inter-state (IGST) scenario.
const SAME_STATE_GSTIN_BRANCH_PREFIX = '33ABCDE1234F1Z';
const SAME_STATE_GSTIN_BRANCH = SAME_STATE_GSTIN_BRANCH_PREFIX + computeGstinChecksumChar(SAME_STATE_GSTIN_BRANCH_PREFIX);
const SAME_STATE_GSTIN_SUPPLIER_PREFIX = '33FGHIJ5678K1Z';
const SAME_STATE_GSTIN_SUPPLIER = SAME_STATE_GSTIN_SUPPLIER_PREFIX + computeGstinChecksumChar(SAME_STATE_GSTIN_SUPPLIER_PREFIX);
const DIFFERENT_STATE_GSTIN_SUPPLIER_PREFIX = '29LMNOP9012Q1Z';
const DIFFERENT_STATE_GSTIN_SUPPLIER = DIFFERENT_STATE_GSTIN_SUPPLIER_PREFIX + computeGstinChecksumChar(DIFFERENT_STATE_GSTIN_SUPPLIER_PREFIX);

let databaseAvailable = false;
let organizationTypeId = '';
let industryTypeId = '';
let tnStateId = '';
let registeredOfficeId = '';
let headOfficeId = '';
let rawMaterialSupplierTypeId = '';
let rawMaterialItemTypeId = '';
let nosUomId = '';
let rawMaterialWarehouseTypeId = '';
let memberRoleId = '';
let gstTaxTypeId = '';

const testUserIds: string[] = [];

async function registerAndLogin(suffix: string) {
  const agent = request.agent(app);
  const email = `pinv-${suffix}-${randomUUID().slice(0, 8)}@erp-platform.local`;
  const password = 'CorrectHorseBattery1!';

  const registerResponse = await agent.post('/api/v1/auth/register').send({
    username: `pinv${suffix}${randomUUID().slice(0, 6)}`,
    fullName: `Purchase Invoice Test ${suffix}`,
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
    organizationName: 'Rock Solid Purchase Invoice Pvt Ltd',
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
    businessEmail: 'contact@rocksolidpinv.example',
    mobileNumber: '+919876500077',
    addresses: [
      {
        addressTypeId: registeredOfficeId,
        addressLine1: 'Plot 31, Industrial Estate',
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

async function createBranch(agent: ReturnType<typeof request.agent>, organizationId: string, branchCode: string, gstin: string | null = SAME_STATE_GSTIN_BRANCH) {
  const response = await agent.post('/api/v1/branches').send({
    organizationId,
    branchEntityTypeId: headOfficeId,
    branchName: 'Chennai Head Office',
    branchCode,
    effectiveFrom: '2024-01-01',
    addresses: [{ addressLine1: 'No. 1, Mount Road', countryCode: 'IN', stateId: tnStateId, city: 'Chennai', postalCode: '600002' }],
    contacts: [{ contactPerson: 'Ravi Shankar', mobileNumber: '+919876512345' }],
    taxRegistrations: gstin ? [{ taxTypeId: gstTaxTypeId, registrationNumber: gstin }] : [],
    isPrimaryBranch: false,
    bankAccounts: [],
  });
  expect(response.status).toBe(201);
  return response.body.data.branch.id as string;
}

async function createWarehouse(agent: ReturnType<typeof request.agent>, organizationId: string, branchId: string, code: string) {
  const response = await agent.post('/api/v1/warehouses').send({
    organizationId,
    branchId,
    warehouseCode: code,
    warehouseName: 'Main Raw Material Store',
    warehouseTypeId: rawMaterialWarehouseTypeId,
    addresses: [{ addressLine1: 'No. 9, Depot Road', countryCode: 'IN', stateId: tnStateId, city: 'Chennai', postalCode: '600003' }],
    contacts: [],
  });
  expect(response.status).toBe(201);
  return response.body.data.warehouse.id as string;
}

async function createSupplier(agent: ReturnType<typeof request.agent>, organizationId: string, code: string, gstin: string | null = SAME_STATE_GSTIN_SUPPLIER) {
  const response = await agent.post('/api/v1/suppliers').send({
    organizationId,
    supplierTypeId: rawMaterialSupplierTypeId,
    supplierName: 'Southern Stone Suppliers',
    supplierCode: code,
    addresses: [{ addressLine1: 'No. 5, Quarry Road', countryCode: 'IN', stateId: tnStateId, city: 'Chennai' }],
    contacts: [],
    taxRegistrations: gstin ? [{ taxTypeId: gstTaxTypeId, registrationNumber: gstin }] : [],
    bankAccounts: [],
  });
  expect(response.status).toBe(201);
  return response.body.data.supplier.id as string;
}

async function createItem(agent: ReturnType<typeof request.agent>, organizationId: string, code: string, gstRatePercent = 18) {
  const response = await agent.post('/api/v1/items').send({
    organizationId,
    itemTypeId: rawMaterialItemTypeId,
    baseUomId: nosUomId,
    itemCode: code,
    itemName: '20mm Aggregate',
    isStockItem: true,
    gstRatePercent,
  });
  expect(response.status).toBe(201);
  return response.body.data.item.id as string;
}

async function createManualGrn(
  agent: ReturnType<typeof request.agent>,
  organizationId: string,
  branchId: string,
  warehouseId: string,
  supplierId: string,
  itemId: string,
  overrides: Record<string, unknown> = {},
) {
  const response = await agent.post('/api/v1/grns').send({
    organizationId,
    branchId,
    sourceType: 'MANUAL',
    supplierId,
    warehouseId,
    // quantity is in Kg (10000 = 10 Ton) and Rate (PP) is per-Ton: lineAmount = 10 * 100 = 1000,
    // tax 18% = 180, grandTotal = 1180.
    items: [{ itemId, quantity: 10000, purchaseRate: 100 }],
    ...overrides,
  });
  expect(response.status).toBe(201);
  return response.body.data.grn as { id: string; supplierId: string; grandTotal: number };
}

async function downgradeToMember(userId: string, organizationId: string) {
  await pool.query(`UPDATE user_organization_memberships SET role_id = $1 WHERE user_id = $2 AND organization_id = $3`, [
    memberRoleId,
    userId,
    organizationId,
  ]);
}

interface JournalLineRow {
  account_code: string;
  debit_amount: string;
  credit_amount: string;
  supplier_id: string | null;
}

async function findJournalEntryLines(purchaseInvoiceId: string): Promise<JournalLineRow[]> {
  const result = await pool.query<JournalLineRow>(
    `SELECT coa.account_code, jel.debit_amount, jel.credit_amount, jel.supplier_id
     FROM purchase_invoices pi
     JOIN journal_entries je ON je.id = pi.journal_entry_id
     JOIN journal_entry_lines jel ON jel.journal_entry_id = je.id
     JOIN chart_of_accounts coa ON coa.id = jel.account_id
     WHERE pi.id = $1
     ORDER BY jel.line_order ASC`,
    [purchaseInvoiceId],
  );
  return result.rows;
}

async function findReversalJournalEntryLines(purchaseInvoiceId: string): Promise<JournalLineRow[]> {
  const result = await pool.query<JournalLineRow>(
    `SELECT coa.account_code, jel.debit_amount, jel.credit_amount, jel.supplier_id
     FROM purchase_invoices pi
     JOIN journal_entries je ON je.id = pi.reversal_journal_entry_id
     JOIN journal_entry_lines jel ON jel.journal_entry_id = je.id
     JOIN chart_of_accounts coa ON coa.id = jel.account_id
     WHERE pi.id = $1
     ORDER BY jel.line_order ASC`,
    [purchaseInvoiceId],
  );
  return result.rows;
}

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
      pool.query<{ id: string }>(`SELECT id FROM common_masters WHERE master_type = 'BRANCH_ENTITY_TYPE' AND master_code = 'HEAD_OFFICE'`),
      pool.query<{ id: string }>(`SELECT id FROM common_masters WHERE master_type = 'SUPPLIER_TYPE' AND master_code = 'RAW_MATERIAL'`),
      pool.query<{ id: string }>(`SELECT id FROM common_masters WHERE master_type = 'ITEM_TYPE' AND master_code = 'RAW_MATERIAL'`),
      pool.query<{ id: string }>(`SELECT id FROM common_masters WHERE master_type = 'UOM' AND master_code = 'NOS'`),
      pool.query<{ id: string }>(`SELECT id FROM common_masters WHERE master_type = 'WAREHOUSE_TYPE' AND master_code = 'RAW_MATERIAL'`),
      pool.query<{ id: string }>(`SELECT id FROM roles WHERE role_code = 'MEMBER'`),
      pool.query<{ id: string }>(`SELECT id FROM common_masters WHERE master_type = 'TAX_TYPE' AND master_code = 'IN-GST'`),
    ]);

    organizationTypeId = lookups[0].rows[0].id;
    industryTypeId = lookups[1].rows[0].id;
    tnStateId = lookups[2].rows[0].id;
    registeredOfficeId = lookups[3].rows[0].id;
    headOfficeId = lookups[4].rows[0].id;
    rawMaterialSupplierTypeId = lookups[5].rows[0].id;
    rawMaterialItemTypeId = lookups[6].rows[0].id;
    nosUomId = lookups[7].rows[0].id;
    rawMaterialWarehouseTypeId = lookups[8].rows[0].id;
    memberRoleId = lookups[9].rows[0].id;
    gstTaxTypeId = lookups[10].rows[0].id;

    const primary = await registerAndLogin('primary');
    primaryAgent = primary.agent;
    primaryOrgId = await setUpOrganization(primaryAgent, 'PINV-PRI');

    const second = await registerAndLogin('second');
    secondAgent = second.agent;
    secondOrgId = await setUpOrganization(secondAgent, 'PINV-SEC');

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
        // purchase_invoices references journal_entries (ON DELETE RESTRICT), so it must be cleared
        // first; journal_entries is self-referential (reverses_journal_entry_id, also RESTRICT),
        // so reversal rows are removed before the originals they point back to.
        await pool.query(`DELETE FROM purchase_invoices WHERE organization_id = ANY($1::bigint[])`, [orgIds]);
        await pool.query(`DELETE FROM journal_entries WHERE organization_id = ANY($1::bigint[]) AND is_reversal = true`, [orgIds]);
        await pool.query(`DELETE FROM journal_entries WHERE organization_id = ANY($1::bigint[])`, [orgIds]);
        await pool.query(`DELETE FROM chart_of_accounts WHERE organization_id = ANY($1::bigint[])`, [orgIds]);
        await pool.query(`DELETE FROM grn_audit_log WHERE grn_id IN (SELECT id FROM grns WHERE organization_id = ANY($1::bigint[]))`, [orgIds]);
        await pool.query(`DELETE FROM grn_items WHERE grn_id IN (SELECT id FROM grns WHERE organization_id = ANY($1::bigint[]))`, [orgIds]);
        await pool.query(`DELETE FROM grns WHERE organization_id = ANY($1::bigint[])`, [orgIds]);
        await pool.query(`DELETE FROM ref_number_settings WHERE organization_id = ANY($1::bigint[])`, [orgIds]);
        await pool.query(`DELETE FROM general_settings WHERE organization_id = ANY($1::bigint[])`, [orgIds]);
        await pool.query(`DELETE FROM warehouses WHERE organization_id = ANY($1::bigint[])`, [orgIds]);
        await pool.query(`DELETE FROM items WHERE organization_id = ANY($1::bigint[])`, [orgIds]);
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

describe('Purchase Invoice module (requires a reachable PostgreSQL database)', () => {
  it('rejects anonymous access to every purchase invoice endpoint', async () => {
    if (!databaseAvailable) {
      console.warn('Skipping: no reachable PostgreSQL database for integration tests');
      return;
    }

    expect((await request(app).post('/api/v1/purchase-invoices').send({})).status).toBe(401);
    expect((await request(app).get('/api/v1/purchase-invoices/preview').query({ organizationId: '1', grnId: '1' })).status).toBe(401);
    expect((await request(app).get('/api/v1/purchase-invoices/by-grn/1').query({ organizationId: '1' })).status).toBe(401);
    expect((await request(app).post('/api/v1/purchase-invoices/1/cancel').send({})).status).toBe(401);
  });

  it('previews a purchase invoice posting (items, GST split, posting lines) without writing anything, then posts it for real afterwards', async () => {
    if (!databaseAvailable) return;

    const branchId = await createBranch(primaryAgent, primaryOrgId, 'PINV-PREV-BR');
    const warehouseId = await createWarehouse(primaryAgent, primaryOrgId, branchId, 'PINV-PREV-WH');
    const supplierId = await createSupplier(primaryAgent, primaryOrgId, 'PINV-PREV-SUP');
    const itemId = await createItem(primaryAgent, primaryOrgId, 'PINV-PREV-ITM', 18);
    const grn = await createManualGrn(primaryAgent, primaryOrgId, branchId, warehouseId, supplierId, itemId, {
      supplierInvoiceNo: 'SUP-PREV-001',
      supplierInvoiceDate: '2026-01-10',
    });

    const preview = await primaryAgent.get('/api/v1/purchase-invoices/preview').query({ organizationId: primaryOrgId, grnId: grn.id });
    expect(preview.status).toBe(200);
    expect(preview.body.data.preview.supplierId).toBe(supplierId);
    expect(preview.body.data.preview.supplierInvoiceNo).toBe('SUP-PREV-001');
    expect(preview.body.data.preview.isIntraState).toBe(true);
    expect(preview.body.data.preview.subtotalAmount).toBe(1000);
    expect(preview.body.data.preview.taxAmount).toBe(180);
    expect(preview.body.data.preview.cgstAmount).toBe(90);
    expect(preview.body.data.preview.sgstAmount).toBe(90);
    expect(preview.body.data.preview.grandTotal).toBe(1180);
    expect(preview.body.data.preview.items).toHaveLength(1);
    expect(preview.body.data.preview.items[0]).toEqual(expect.objectContaining({ itemId, taxPercent: 18, cgstAmount: 90, sgstAmount: 90 }));
    expect(preview.body.data.preview.journalLines).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ accountCode: 'PURCHASE_GRN_CLEARING', accountName: 'Purchase / GRN Clearing', debitAmount: 1000, creditAmount: 0 }),
        expect.objectContaining({ accountCode: 'CGST_INPUT_CREDIT', debitAmount: 90, creditAmount: 0 }),
        expect.objectContaining({ accountCode: 'SGST_INPUT_CREDIT', debitAmount: 90, creditAmount: 0 }),
        expect.objectContaining({ accountCode: 'ACCOUNTS_PAYABLE_TRADE_CREDITORS', debitAmount: 0, creditAmount: 1180 }),
      ]),
    );

    // Nothing was written by the preview - no purchase invoice exists for this GRN yet.
    const stillNone = await primaryAgent.get(`/api/v1/purchase-invoices/by-grn/${grn.id}`).query({ organizationId: primaryOrgId });
    expect(stillNone.body.data.purchaseInvoice).toBeNull();

    const posted = await primaryAgent.post('/api/v1/purchase-invoices').send({ organizationId: primaryOrgId, grnId: grn.id });
    expect(posted.status).toBe(201);
    // The GRN's own supplier invoice number/date must round-trip onto the posted invoice summary.
    expect(posted.body.data.purchaseInvoice.supplierInvoiceNo).toBe('SUP-PREV-001');
    expect(posted.body.data.purchaseInvoice.supplierInvoiceDate).toBeTruthy();

    const afterPostByGrn = await primaryAgent.get(`/api/v1/purchase-invoices/by-grn/${grn.id}`).query({ organizationId: primaryOrgId });
    expect(afterPostByGrn.body.data.purchaseInvoice.supplierInvoiceNo).toBe('SUP-PREV-001');

    // The GRN list's own Supplier Invoice No / Purchase Invoice No columns must show the same values.
    const grnListAfterPreviewPost = await primaryAgent.get('/api/v1/grns').query({ organizationId: primaryOrgId });
    const grnListItem = grnListAfterPreviewPost.body.data.items.find((item: { id: string }) => item.id === grn.id);
    expect(grnListItem?.supplierInvoiceNo).toBe('SUP-PREV-001');
    expect(grnListItem?.purchaseInvoiceNo).toBe(posted.body.data.purchaseInvoice.purchaseInvoiceNo);

    // Previewing an already-invoiced GRN is rejected the same way a second post would be.
    const previewAfterPost = await primaryAgent.get('/api/v1/purchase-invoices/preview').query({ organizationId: primaryOrgId, grnId: grn.id });
    expect(previewAfterPost.status).toBe(409);
  });

  it(
    'rejects posting a purchase invoice when the same supplier invoice number was already posted for this supplier, but allows it again ' +
      'once the earlier invoice is cancelled',
    async () => {
      if (!databaseAvailable) return;

      const branchId = await createBranch(primaryAgent, primaryOrgId, 'PINV-DUPINV-BR');
      const warehouseId = await createWarehouse(primaryAgent, primaryOrgId, branchId, 'PINV-DUPINV-WH');
      const supplierId = await createSupplier(primaryAgent, primaryOrgId, 'PINV-DUPINV-SUP');
      const itemId = await createItem(primaryAgent, primaryOrgId, 'PINV-DUPINV-ITM', 18);

      const firstGrn = await createManualGrn(primaryAgent, primaryOrgId, branchId, warehouseId, supplierId, itemId, { supplierInvoiceNo: 'SUP-DUP-001' });
      const secondGrn = await createManualGrn(primaryAgent, primaryOrgId, branchId, warehouseId, supplierId, itemId, { supplierInvoiceNo: 'SUP-DUP-001' });

      const firstPosted = await primaryAgent.post('/api/v1/purchase-invoices').send({ organizationId: primaryOrgId, grnId: firstGrn.id });
      expect(firstPosted.status).toBe(201);
      const firstPurchaseInvoiceId: string = firstPosted.body.data.purchaseInvoice.id;

      const duplicateAttempt = await primaryAgent.post('/api/v1/purchase-invoices').send({ organizationId: primaryOrgId, grnId: secondGrn.id });
      expect(duplicateAttempt.status).toBe(409);
      expect(duplicateAttempt.body.errors).toEqual(
        expect.arrayContaining([expect.objectContaining({ field: 'supplierInvoiceNo', message: expect.stringContaining('SUP-DUP-001') })]),
      );

      const duplicatePreview = await primaryAgent.get('/api/v1/purchase-invoices/preview').query({ organizationId: primaryOrgId, grnId: secondGrn.id });
      expect(duplicatePreview.status).toBe(409);

      const cancelled = await primaryAgent.post(`/api/v1/purchase-invoices/${firstPurchaseInvoiceId}/cancel`).send({});
      expect(cancelled.status).toBe(200);

      const secondPosted = await primaryAgent.post('/api/v1/purchase-invoices').send({ organizationId: primaryOrgId, grnId: secondGrn.id });
      expect(secondPosted.status).toBe(201);
    },
  );

  it(
    'posts a purchase invoice from a GRN, creating a balanced journal entry with the GL/purchase, CGST+SGST input credit and supplier ' +
      'payable postings, and rejects posting a second one for the same GRN',
    async () => {
      if (!databaseAvailable) return;

      const branchId = await createBranch(primaryAgent, primaryOrgId, 'PINV-POST-BR');
      const warehouseId = await createWarehouse(primaryAgent, primaryOrgId, branchId, 'PINV-POST-WH');
      const supplierId = await createSupplier(primaryAgent, primaryOrgId, 'PINV-POST-SUP');
      const itemId = await createItem(primaryAgent, primaryOrgId, 'PINV-POST-ITM', 18);
      const grn = await createManualGrn(primaryAgent, primaryOrgId, branchId, warehouseId, supplierId, itemId);

      const beforePost = await primaryAgent.get(`/api/v1/purchase-invoices/by-grn/${grn.id}`).query({ organizationId: primaryOrgId });
      expect(beforePost.status).toBe(200);
      expect(beforePost.body.data.purchaseInvoice).toBeNull();

      const grnListBefore = await primaryAgent.get('/api/v1/grns').query({ organizationId: primaryOrgId });
      const grnListItemBefore = grnListBefore.body.data.items.find((item: { id: string }) => item.id === grn.id);
      expect(grnListItemBefore?.purchaseInvoiceStatus).toBe('NOT_POSTED');
      expect(grnListItemBefore?.purchaseInvoiceNo).toBeNull();

      const posted = await primaryAgent.post('/api/v1/purchase-invoices').send({ organizationId: primaryOrgId, grnId: grn.id });
      expect(posted.status).toBe(201);
      expect(posted.body.data.purchaseInvoice.purchaseInvoiceNo).toMatch(/^PINV\//);
      expect(posted.body.data.purchaseInvoice.invoiceStatus).toBe('POSTED');
      expect(posted.body.data.purchaseInvoice.grnId).toBe(grn.id);
      expect(posted.body.data.purchaseInvoice.subtotalAmount).toBe(1000);
      expect(posted.body.data.purchaseInvoice.taxAmount).toBe(180);
      expect(posted.body.data.purchaseInvoice.grandTotal).toBe(1180);
      // Supplier and branch GSTINs are both Tamil Nadu (state 33) in this test's fixtures - same
      // state means CGST+SGST, 90 each, never IGST.
      expect(posted.body.data.purchaseInvoice.isIntraState).toBe(true);
      expect(posted.body.data.purchaseInvoice.cgstAmount).toBe(90);
      expect(posted.body.data.purchaseInvoice.sgstAmount).toBe(90);
      expect(posted.body.data.purchaseInvoice.igstAmount).toBe(0);
      expect(posted.body.data.purchaseInvoice.supplierGstin).toBe(SAME_STATE_GSTIN_SUPPLIER);
      expect(posted.body.data.purchaseInvoice.recipientGstin).toBe(SAME_STATE_GSTIN_BRANCH);
      expect(posted.body.data.purchaseInvoice.items).toHaveLength(1);
      expect(posted.body.data.purchaseInvoice.items[0]).toEqual(
        expect.objectContaining({ itemId, taxPercent: 18, cgstPercent: 9, cgstAmount: 90, sgstPercent: 9, sgstAmount: 90, igstPercent: 0, igstAmount: 0 }),
      );
      const purchaseInvoiceId: string = posted.body.data.purchaseInvoice.id;

      const lines = await findJournalEntryLines(purchaseInvoiceId);
      expect(lines).toHaveLength(4);
      expect(lines).toEqual(
        expect.arrayContaining([
          expect.objectContaining({ account_code: 'PURCHASE_GRN_CLEARING', debit_amount: '1000.00', credit_amount: '0.00', supplier_id: null }),
          expect.objectContaining({ account_code: 'CGST_INPUT_CREDIT', debit_amount: '90.00', credit_amount: '0.00', supplier_id: null }),
          expect.objectContaining({ account_code: 'SGST_INPUT_CREDIT', debit_amount: '90.00', credit_amount: '0.00', supplier_id: null }),
          expect.objectContaining({ account_code: 'ACCOUNTS_PAYABLE_TRADE_CREDITORS', debit_amount: '0.00', credit_amount: '1180.00', supplier_id: supplierId }),
        ]),
      );
      const totalDebit = lines.reduce((sum, line) => sum + Number(line.debit_amount), 0);
      const totalCredit = lines.reduce((sum, line) => sum + Number(line.credit_amount), 0);
      expect(totalDebit).toBe(totalCredit);

      // The same posted lines, but resolved with display names and returned over the API itself -
      // this is what the GRN view's Purchase Invoice tab renders as the "Journal Entry" section.
      expect(posted.body.data.purchaseInvoice.journalLines).toHaveLength(4);
      expect(posted.body.data.purchaseInvoice.journalLines).toEqual(
        expect.arrayContaining([
          expect.objectContaining({ accountCode: 'PURCHASE_GRN_CLEARING', accountName: 'Purchase / GRN Clearing', debitAmount: 1000, creditAmount: 0 }),
          expect.objectContaining({ accountCode: 'CGST_INPUT_CREDIT', accountName: 'CGST Input Credit', debitAmount: 90, creditAmount: 0 }),
          expect.objectContaining({ accountCode: 'SGST_INPUT_CREDIT', accountName: 'SGST Input Credit', debitAmount: 90, creditAmount: 0 }),
          expect.objectContaining({
            accountCode: 'ACCOUNTS_PAYABLE_TRADE_CREDITORS',
            accountName: 'Accounts Payable - Trade Creditors',
            debitAmount: 0,
            creditAmount: 1180,
          }),
        ]),
      );
      expect(posted.body.data.purchaseInvoice.reversalJournalLines).toBeNull();

      const afterPost = await primaryAgent.get(`/api/v1/purchase-invoices/by-grn/${grn.id}`).query({ organizationId: primaryOrgId });
      expect(afterPost.body.data.purchaseInvoice.id).toBe(purchaseInvoiceId);
      expect(afterPost.body.data.purchaseInvoice.journalLines).toHaveLength(4);

      const grnListAfter = await primaryAgent.get('/api/v1/grns').query({ organizationId: primaryOrgId });
      const grnListItemAfter = grnListAfter.body.data.items.find((item: { id: string }) => item.id === grn.id);
      expect(grnListItemAfter?.purchaseInvoiceStatus).toBe('POSTED');
      // The GRN list's own Purchase Invoice No column should reflect the system-generated number -
      // same value the posting response itself returned.
      expect(grnListItemAfter?.purchaseInvoiceNo).toBe(posted.body.data.purchaseInvoice.purchaseInvoiceNo);

      const duplicate = await primaryAgent.post('/api/v1/purchase-invoices').send({ organizationId: primaryOrgId, grnId: grn.id });
      expect(duplicate.status).toBe(409);
    },
  );

  it('posts IGST (not CGST+SGST) when the supplier and branch GSTINs are in different states', async () => {
    if (!databaseAvailable) return;

    const branchId = await createBranch(primaryAgent, primaryOrgId, 'PINV-IGST-BR');
    const warehouseId = await createWarehouse(primaryAgent, primaryOrgId, branchId, 'PINV-IGST-WH');
    const supplierId = await createSupplier(primaryAgent, primaryOrgId, 'PINV-IGST-SUP', DIFFERENT_STATE_GSTIN_SUPPLIER);
    const itemId = await createItem(primaryAgent, primaryOrgId, 'PINV-IGST-ITM', 18);
    const grn = await createManualGrn(primaryAgent, primaryOrgId, branchId, warehouseId, supplierId, itemId);

    const posted = await primaryAgent.post('/api/v1/purchase-invoices').send({ organizationId: primaryOrgId, grnId: grn.id });
    expect(posted.status).toBe(201);
    expect(posted.body.data.purchaseInvoice.isIntraState).toBe(false);
    expect(posted.body.data.purchaseInvoice.cgstAmount).toBe(0);
    expect(posted.body.data.purchaseInvoice.sgstAmount).toBe(0);
    expect(posted.body.data.purchaseInvoice.igstAmount).toBe(180);
    const purchaseInvoiceId: string = posted.body.data.purchaseInvoice.id;

    const lines = await findJournalEntryLines(purchaseInvoiceId);
    expect(lines).toHaveLength(3);
    expect(lines).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ account_code: 'PURCHASE_GRN_CLEARING', debit_amount: '1000.00', credit_amount: '0.00' }),
        expect.objectContaining({ account_code: 'IGST_INPUT_CREDIT', debit_amount: '180.00', credit_amount: '0.00' }),
        expect.objectContaining({ account_code: 'ACCOUNTS_PAYABLE_TRADE_CREDITORS', debit_amount: '0.00', credit_amount: '1180.00' }),
      ]),
    );
  });

  it('rejects posting when the supplier has no GSTIN on file', async () => {
    if (!databaseAvailable) return;

    const branchId = await createBranch(primaryAgent, primaryOrgId, 'PINV-NOGST-SUP-BR');
    const warehouseId = await createWarehouse(primaryAgent, primaryOrgId, branchId, 'PINV-NOGST-SUP-WH');
    const supplierId = await createSupplier(primaryAgent, primaryOrgId, 'PINV-NOGST-SUP-SUP', null);
    const itemId = await createItem(primaryAgent, primaryOrgId, 'PINV-NOGST-SUP-ITM');
    const grn = await createManualGrn(primaryAgent, primaryOrgId, branchId, warehouseId, supplierId, itemId);

    const postAttempt = await primaryAgent.post('/api/v1/purchase-invoices').send({ organizationId: primaryOrgId, grnId: grn.id });
    expect(postAttempt.status).toBe(422);
    expect(postAttempt.body.errors).toEqual(
      expect.arrayContaining([expect.objectContaining({ field: 'supplierId', message: expect.stringContaining('GSTIN') })]),
    );
  });

  it('rejects posting when neither the receiving branch nor the organization has a GSTIN on file', async () => {
    if (!databaseAvailable) return;

    const branchId = await createBranch(primaryAgent, primaryOrgId, 'PINV-NOGST-BR-BR', null);
    const warehouseId = await createWarehouse(primaryAgent, primaryOrgId, branchId, 'PINV-NOGST-BR-WH');
    const supplierId = await createSupplier(primaryAgent, primaryOrgId, 'PINV-NOGST-BR-SUP');
    const itemId = await createItem(primaryAgent, primaryOrgId, 'PINV-NOGST-BR-ITM');
    const grn = await createManualGrn(primaryAgent, primaryOrgId, branchId, warehouseId, supplierId, itemId);

    const postAttempt = await primaryAgent.post('/api/v1/purchase-invoices').send({ organizationId: primaryOrgId, grnId: grn.id });
    expect(postAttempt.status).toBe(422);
    expect(postAttempt.body.errors).toEqual(
      expect.arrayContaining([expect.objectContaining({ field: 'branchId', message: expect.stringContaining('GSTIN') })]),
    );
  });

  it('rejects posting a purchase invoice for a cancelled GRN', async () => {
    if (!databaseAvailable) return;

    const branchId = await createBranch(primaryAgent, primaryOrgId, 'PINV-CXL-BR');
    const warehouseId = await createWarehouse(primaryAgent, primaryOrgId, branchId, 'PINV-CXL-WH');
    const supplierId = await createSupplier(primaryAgent, primaryOrgId, 'PINV-CXL-SUP');
    const itemId = await createItem(primaryAgent, primaryOrgId, 'PINV-CXL-ITM');
    const grn = await createManualGrn(primaryAgent, primaryOrgId, branchId, warehouseId, supplierId, itemId);

    const cancelGrn = await primaryAgent.patch(`/api/v1/grns/${grn.id}/status`).send({ action: 'cancel' });
    expect(cancelGrn.status).toBe(200);

    const postAttempt = await primaryAgent.post('/api/v1/purchase-invoices').send({ organizationId: primaryOrgId, grnId: grn.id });
    expect(postAttempt.status).toBe(422);
    expect(postAttempt.body.errors).toEqual(expect.arrayContaining([expect.objectContaining({ field: 'grnId' })]));
  });

  it('cancels a posted purchase invoice with an equal-and-opposite reversing journal entry, and rejects cancelling it again', async () => {
    if (!databaseAvailable) return;

    const branchId = await createBranch(primaryAgent, primaryOrgId, 'PINV-REV-BR');
    const warehouseId = await createWarehouse(primaryAgent, primaryOrgId, branchId, 'PINV-REV-WH');
    const supplierId = await createSupplier(primaryAgent, primaryOrgId, 'PINV-REV-SUP');
    const itemId = await createItem(primaryAgent, primaryOrgId, 'PINV-REV-ITM', 18);
    const grn = await createManualGrn(primaryAgent, primaryOrgId, branchId, warehouseId, supplierId, itemId);

    const posted = await primaryAgent.post('/api/v1/purchase-invoices').send({ organizationId: primaryOrgId, grnId: grn.id });
    expect(posted.status).toBe(201);
    const purchaseInvoiceId: string = posted.body.data.purchaseInvoice.id;

    const originalLines = await findJournalEntryLines(purchaseInvoiceId);

    const cancelled = await primaryAgent.post(`/api/v1/purchase-invoices/${purchaseInvoiceId}/cancel`).send({ remarks: 'Posted by mistake' });
    expect(cancelled.status).toBe(200);
    expect(cancelled.body.data.purchaseInvoice.invoiceStatus).toBe('CANCELLED');
    expect(cancelled.body.data.purchaseInvoice.cancellationRemarks).toBe('Posted by mistake');

    const reversalLines = await findReversalJournalEntryLines(purchaseInvoiceId);
    expect(reversalLines).toHaveLength(originalLines.length);
    for (const original of originalLines) {
      const mirrored = reversalLines.find((line) => line.account_code === original.account_code);
      expect(mirrored).toEqual(expect.objectContaining({ debit_amount: original.credit_amount, credit_amount: original.debit_amount }));
    }

    // Same reversing lines, resolved with display names over the API - what the Purchase Invoice
    // tab shows as "Reversal Journal Entry" once an invoice has been cancelled.
    expect(cancelled.body.data.purchaseInvoice.journalLines).toHaveLength(originalLines.length);
    expect(cancelled.body.data.purchaseInvoice.reversalJournalLines).toHaveLength(originalLines.length);
    for (const original of originalLines) {
      const mirrored = cancelled.body.data.purchaseInvoice.reversalJournalLines.find(
        (line: { accountCode: string }) => line.accountCode === original.account_code,
      );
      expect(mirrored).toEqual(expect.objectContaining({ debitAmount: Number(original.credit_amount), creditAmount: Number(original.debit_amount) }));
    }

    const grnListAfterCancel = await primaryAgent.get('/api/v1/grns').query({ organizationId: primaryOrgId });
    expect(grnListAfterCancel.body.data.items.find((item: { id: string }) => item.id === grn.id)?.purchaseInvoiceStatus).toBe('CANCELLED');

    const reCancel = await primaryAgent.post(`/api/v1/purchase-invoices/${purchaseInvoiceId}/cancel`).send({});
    expect(reCancel.status).toBe(422);
  });

  it('denies a MEMBER-role user from posting or cancelling a purchase invoice, while viewing still succeeds', async () => {
    if (!databaseAvailable) return;

    const { agent: memberAgent, userId: memberUserId } = await registerAndLogin('member');
    const memberOrgId = await setUpOrganization(memberAgent, 'PINV-MEM');

    const branchId = await createBranch(memberAgent, memberOrgId, 'PINV-MEM-BR');
    const warehouseId = await createWarehouse(memberAgent, memberOrgId, branchId, 'PINV-MEM-WH');
    const supplierId = await createSupplier(memberAgent, memberOrgId, 'PINV-MEM-SUP');
    const itemId = await createItem(memberAgent, memberOrgId, 'PINV-MEM-ITM');
    const grn = await createManualGrn(memberAgent, memberOrgId, branchId, warehouseId, supplierId, itemId);

    const posted = await memberAgent.post('/api/v1/purchase-invoices').send({ organizationId: memberOrgId, grnId: grn.id });
    expect(posted.status).toBe(201);
    const purchaseInvoiceId: string = posted.body.data.purchaseInvoice.id;

    const secondGrn = await createManualGrn(memberAgent, memberOrgId, branchId, warehouseId, supplierId, itemId);

    await downgradeToMember(memberUserId, memberOrgId);

    expect((await memberAgent.get(`/api/v1/purchase-invoices/by-grn/${grn.id}`).query({ organizationId: memberOrgId })).status).toBe(200);

    const deniedPost = await memberAgent.post('/api/v1/purchase-invoices').send({ organizationId: memberOrgId, grnId: secondGrn.id });
    expect(deniedPost.status).toBe(403);

    const deniedCancel = await memberAgent.post(`/api/v1/purchase-invoices/${purchaseInvoiceId}/cancel`).send({});
    expect(deniedCancel.status).toBe(403);
  });

  it('rejects posting a purchase invoice for a GRN belonging to another organization', async () => {
    if (!databaseAvailable) return;

    const otherBranchId = await createBranch(secondAgent, secondOrgId, 'PINV-CROSS-BR');
    const otherWarehouseId = await createWarehouse(secondAgent, secondOrgId, otherBranchId, 'PINV-CROSS-WH');
    const otherSupplierId = await createSupplier(secondAgent, secondOrgId, 'PINV-CROSS-SUP');
    const otherItemId = await createItem(secondAgent, secondOrgId, 'PINV-CROSS-ITM');
    const otherGrn = await createManualGrn(secondAgent, secondOrgId, otherBranchId, otherWarehouseId, otherSupplierId, otherItemId);

    const crossOrgAttempt = await primaryAgent.post('/api/v1/purchase-invoices').send({ organizationId: primaryOrgId, grnId: otherGrn.id });
    expect(crossOrgAttempt.status).toBe(404);

    const outsiderAttempt = await outsiderAgent.post('/api/v1/purchase-invoices').send({ organizationId: secondOrgId, grnId: otherGrn.id });
    expect(outsiderAttempt.status).toBe(404);
  });

  it('filters the GRN list by purchaseInvoiceStatus (NOT_POSTED, POSTED, CANCELLED) independently of the other GRN list filters', async () => {
    if (!databaseAvailable) return;

    const branchId = await createBranch(primaryAgent, primaryOrgId, 'PINV-FILT-BR');
    const warehouseId = await createWarehouse(primaryAgent, primaryOrgId, branchId, 'PINV-FILT-WH');
    const supplierId = await createSupplier(primaryAgent, primaryOrgId, 'PINV-FILT-SUP');
    const itemId = await createItem(primaryAgent, primaryOrgId, 'PINV-FILT-ITM');

    const notPostedGrn = await createManualGrn(primaryAgent, primaryOrgId, branchId, warehouseId, supplierId, itemId);

    const postedGrn = await createManualGrn(primaryAgent, primaryOrgId, branchId, warehouseId, supplierId, itemId);
    const postedInvoice = await primaryAgent.post('/api/v1/purchase-invoices').send({ organizationId: primaryOrgId, grnId: postedGrn.id });
    expect(postedInvoice.status).toBe(201);

    const cancelledGrn = await createManualGrn(primaryAgent, primaryOrgId, branchId, warehouseId, supplierId, itemId);
    const cancelledInvoice = await primaryAgent.post('/api/v1/purchase-invoices').send({ organizationId: primaryOrgId, grnId: cancelledGrn.id });
    expect(cancelledInvoice.status).toBe(201);
    const cancelResult = await primaryAgent.post(`/api/v1/purchase-invoices/${cancelledInvoice.body.data.purchaseInvoice.id}/cancel`).send({});
    expect(cancelResult.status).toBe(200);

    const fetchIds = async (purchaseInvoiceStatus: 'NOT_POSTED' | 'POSTED' | 'CANCELLED') => {
      const response = await primaryAgent.get('/api/v1/grns').query({ organizationId: primaryOrgId, purchaseInvoiceStatus });
      expect(response.status).toBe(200);
      const items: { id: string; purchaseInvoiceStatus: string }[] = response.body.data.items;
      expect(items.every((item) => item.purchaseInvoiceStatus === purchaseInvoiceStatus)).toBe(true);
      return items.map((item) => item.id);
    };

    const notPostedIds = await fetchIds('NOT_POSTED');
    expect(notPostedIds).toContain(notPostedGrn.id);
    expect(notPostedIds).not.toContain(postedGrn.id);
    expect(notPostedIds).not.toContain(cancelledGrn.id);

    const postedIds = await fetchIds('POSTED');
    expect(postedIds).toContain(postedGrn.id);
    expect(postedIds).not.toContain(notPostedGrn.id);
    expect(postedIds).not.toContain(cancelledGrn.id);

    const cancelledIds = await fetchIds('CANCELLED');
    expect(cancelledIds).toContain(cancelledGrn.id);
    expect(cancelledIds).not.toContain(notPostedGrn.id);
    expect(cancelledIds).not.toContain(postedGrn.id);
  });
});
