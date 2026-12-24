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
let rawMaterialItemTypeId = '';
let finishedGoodsItemTypeId = '';
let nosUomId = '';
let kgUomId = '';

const testUserIds: string[] = [];

// The register endpoint is rate-limited (5 attempts per 15 minutes, shared across this whole
// test file's single app instance) - every test below reuses one of a small, fixed number of
// registered users/organizations instead of registering a fresh one per assertion.
async function registerAndLogin(suffix: string) {
  const agent = request.agent(app);
  const email = `item-${suffix}-${randomUUID().slice(0, 8)}@erp-platform.local`;
  const password = 'CorrectHorseBattery1!';

  const registerResponse = await agent.post('/api/v1/auth/register').send({
    username: `item${suffix}${randomUUID().slice(0, 6)}`,
    fullName: `Item Test ${suffix}`,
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

function validItemPayload(organizationId: string, itemCode: string, overrides: Record<string, unknown> = {}) {
  return {
    organizationId,
    itemTypeId: rawMaterialItemTypeId,
    baseUomId: nosUomId,
    itemCode,
    itemName: '20mm Aggregate',
    isStockItem: true,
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
      pool.query<{ id: string }>(`SELECT id FROM common_masters WHERE master_type = 'ITEM_TYPE' AND master_code = 'RAW_MATERIAL'`),
      pool.query<{ id: string }>(`SELECT id FROM common_masters WHERE master_type = 'ITEM_TYPE' AND master_code = 'FINISHED_GOODS'`),
      pool.query<{ id: string }>(`SELECT id FROM common_masters WHERE master_type = 'UOM' AND master_code = 'NOS'`),
      pool.query<{ id: string }>(`SELECT id FROM common_masters WHERE master_type = 'UOM' AND master_code = 'KG'`),
    ]);

    organizationTypeId = lookups[0].rows[0].id;
    industryTypeId = lookups[1].rows[0].id;
    tnStateId = lookups[2].rows[0].id;
    registeredOfficeId = lookups[3].rows[0].id;
    headOfficeId = lookups[4].rows[0].id;
    rawMaterialItemTypeId = lookups[5].rows[0].id;
    finishedGoodsItemTypeId = lookups[6].rows[0].id;
    nosUomId = lookups[7].rows[0].id;
    kgUomId = lookups[8].rows[0].id;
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
        await pool.query(`DELETE FROM items WHERE organization_id = ANY($1::bigint[])`, [orgIds]);
        // Sub-categories reference their parent via ON DELETE RESTRICT, so children must go first.
        await pool.query(
          `DELETE FROM item_categories WHERE organization_id = ANY($1::bigint[]) AND parent_category_id IS NOT NULL`,
          [orgIds],
        );
        await pool.query(`DELETE FROM item_categories WHERE organization_id = ANY($1::bigint[])`, [orgIds]);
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

describe('Item Master module (requires a reachable PostgreSQL database)', () => {
  it('rejects item creation without an authenticated session', async () => {
    if (!databaseAvailable) {
      console.warn('Skipping: no reachable PostgreSQL database for integration tests');
      return;
    }

    const response = await request(app).post('/api/v1/items').send(validItemPayload('1', 'NOAUTH'));
    expect(response.status).toBe(401);
  });

  it('rejects anonymous access to the item list, summary and categories endpoints', async () => {
    if (!databaseAvailable) return;

    expect((await request(app).get('/api/v1/items')).status).toBe(401);
    expect((await request(app).get('/api/v1/items/summary')).status).toBe(401);
    expect((await request(app).get('/api/v1/items/categories').query({ organizationId: '1' })).status).toBe(401);
  });

  describe('Item Category hierarchy', () => {
    it('creates top-level and nested sub-categories, rejects duplicates and cross-organization parents', async () => {
      if (!databaseAvailable) return;

      const { agent, organizationId } = await registerLoginAndSetUpOrganization('cat', 'ITM-CAT');
      const { agent: otherAgent, organizationId: otherOrganizationId } = await registerLoginAndSetUpOrganization('cat-other', 'ITM-CAT-OTHER');

      const rootResponse = await agent.post('/api/v1/items/categories').send({ organizationId, categoryName: 'Raw Materials' });
      expect(rootResponse.status).toBe(201);
      const rootCategory = rootResponse.body.data.category;
      expect(rootCategory.parentCategoryId).toBeNull();
      expect(rootCategory.categoryCode).toBe('RAW_MATERIALS');

      const subResponse = await agent
        .post('/api/v1/items/categories')
        .send({ organizationId, categoryName: 'Aggregates', parentCategoryId: rootCategory.id });
      expect(subResponse.status).toBe(201);
      const subCategory = subResponse.body.data.category;
      expect(subCategory.parentCategoryId).toBe(rootCategory.id);

      // A deeper third level is also allowed - unlimited depth.
      const leafResponse = await agent
        .post('/api/v1/items/categories')
        .send({ organizationId, categoryName: '20mm Metal', parentCategoryId: subCategory.id });
      expect(leafResponse.status).toBe(201);
      expect(leafResponse.body.data.category.parentCategoryId).toBe(subCategory.id);

      // Duplicate name at the same level (both top-level and nested) is rejected.
      const dupRoot = await agent.post('/api/v1/items/categories').send({ organizationId, categoryName: 'Raw Materials' });
      expect(dupRoot.status).toBe(409);

      const dupNested = await agent
        .post('/api/v1/items/categories')
        .send({ organizationId, categoryName: 'Aggregates', parentCategoryId: rootCategory.id });
      expect(dupNested.status).toBe(409);

      // The same name is fine under a different parent (sibling uniqueness, not global uniqueness).
      const sameNameElsewhere = await agent.post('/api/v1/items/categories').send({ organizationId, categoryName: 'Aggregates' });
      expect(sameNameElsewhere.status).toBe(201);

      // A parent category belonging to a different organization is rejected.
      const crossOrgParent = await otherAgent
        .post('/api/v1/items/categories')
        .send({ organizationId: otherOrganizationId, categoryName: 'Borrowed', parentCategoryId: rootCategory.id });
      expect(crossOrgParent.status).toBe(422);
      expect(crossOrgParent.body.errors).toEqual(expect.arrayContaining([expect.objectContaining({ field: 'parentCategoryId' })]));

      // Listing returns the full flat tree for the organization, each organization sees only its own.
      const listResponse = await agent.get('/api/v1/items/categories').query({ organizationId });
      expect(listResponse.status).toBe(200);
      const categoryNames = listResponse.body.data.categories.map((category: { categoryName: string }) => category.categoryName);
      expect(categoryNames).toEqual(expect.arrayContaining(['Raw Materials', 'Aggregates', '20mm Metal']));

      const otherOrgList = await otherAgent.get('/api/v1/items/categories').query({ organizationId: otherOrganizationId });
      expect(otherOrgList.body.data.categories).toHaveLength(0);
    });
  });

  it('creates, lists, views, edits, updates status, and enforces item-level validation rules', async () => {
    if (!databaseAvailable) return;

    const { agent, organizationId } = await registerLoginAndSetUpOrganization('happy', 'ITM-HAPPY');

    const beforeSummary = await agent.get('/api/v1/items/summary');
    expect(beforeSummary.body.data.summary).toEqual({ total: 0, active: 0, inactive: 0 });

    const categoryResponse = await agent.post('/api/v1/items/categories').send({ organizationId, categoryName: 'Aggregates' });
    const categoryId = categoryResponse.body.data.category.id;

    // Org-wide item (no branchId), with category, HSN/GST, stock thresholds and pricing.
    const createResponse = await agent.post('/api/v1/items').send(
      validItemPayload(organizationId, 'ITM-01', {
        itemCategoryId: categoryId,
        displayName: '20mm Aggregate (Display)',
        brandName: 'RockSolid',
        hsnCode: '2517',
        gstRatePercent: 5,
        reorderLevel: 100,
        minimumStockLevel: 50,
        maximumStockLevel: 500,
        standardPurchaseRate: 350,
        standardSalesRate: 450,
        currencyCode: 'INR',
      }),
    );
    expect(createResponse.status).toBe(201);
    const created = createResponse.body.data.item;
    expect(created.itemCode).toBe('ITM-01');
    expect(created.itemTypeName).toBe('Raw Material');
    expect(created.itemCategoryName).toBe('Aggregates');
    expect(created.baseUomName).toBe('Nos');
    expect(created.branchId).toBeNull();

    const itemId: string = created.id;

    const afterSummary = await agent.get('/api/v1/items/summary');
    expect(afterSummary.body.data.summary).toEqual({ total: 1, active: 1, inactive: 0 });

    const listResponse = await agent.get('/api/v1/items').query({ search: 'ITM-01' });
    expect(listResponse.status).toBe(200);
    expect(listResponse.body.data.items).toHaveLength(1);
    expect(listResponse.body.data.totalCount).toBe(1);

    const viewResponse = await agent.get(`/api/v1/items/${itemId}/view`);
    expect(viewResponse.status).toBe(200);
    const viewDetail = viewResponse.body.data.item;
    expect(viewDetail.itemCode).toBe('ITM-01');
    expect(viewDetail.itemCategoryName).toBe('Aggregates');
    expect(viewDetail.hsnCode).toBe('2517');
    expect(Number(viewDetail.gstRatePercent)).toBe(5);
    expect(Number(viewDetail.standardSalesRate)).toBe(450);
    expect(viewDetail.hasImage).toBe(false);

    const editResponse = await agent.get(`/api/v1/items/${itemId}/edit`);
    expect(editResponse.status).toBe(200);
    expect(editResponse.body.data.item.itemCode).toBe('ITM-01');
    expect(editResponse.body.data.item.reorderLevel).toBe(100);

    const updateResponse = await agent.put(`/api/v1/items/${itemId}`).send(
      validItemPayload(organizationId, 'ITM-01-RENAMED', {
        itemName: '20mm Aggregate Renamed',
        itemCategoryId: categoryId,
      }),
    );
    expect(updateResponse.status).toBe(200);
    expect(updateResponse.body.data.item.itemCode).toBe('ITM-01-RENAMED');

    const deactivateResponse = await agent.patch(`/api/v1/items/${itemId}/status`).send({ itemStatus: 'inactive' });
    expect(deactivateResponse.status).toBe(200);
    expect(deactivateResponse.body.data.item.itemStatus).toBe('inactive');

    const summaryAfterDeactivate = await agent.get('/api/v1/items/summary');
    expect(summaryAfterDeactivate.body.data.summary).toEqual({ total: 1, active: 0, inactive: 1 });

    const reactivateResponse = await agent.patch(`/api/v1/items/${itemId}/status`).send({ itemStatus: 'active' });
    expect(reactivateResponse.status).toBe(200);
    expect(reactivateResponse.body.data.item.itemStatus).toBe('active');

    // A second, branch-scoped item under the same organization.
    const branchId = await createBranch(agent, organizationId, 'ITM-BR-01');
    const branchScopedItem = await agent
      .post('/api/v1/items')
      .send(validItemPayload(organizationId, 'ITM-02', { branchId, itemTypeId: finishedGoodsItemTypeId, baseUomId: kgUomId }));
    expect(branchScopedItem.status).toBe(201);
    expect(branchScopedItem.body.data.item.branchId).toBe(branchId);
    expect(branchScopedItem.body.data.item.itemTypeName).toBe('Finished Goods');

    const orgScopeList = await agent.get('/api/v1/items').query({ organizationId, itemScope: 'organization' });
    expect(orgScopeList.body.data.items.map((item: { itemCode: string }) => item.itemCode)).toEqual(['ITM-01-RENAMED']);

    const branchScopeList = await agent.get('/api/v1/items').query({ organizationId, itemScope: 'branch' });
    expect(branchScopeList.body.data.items.map((item: { itemCode: string }) => item.itemCode)).toEqual(['ITM-02']);

    // A duplicate item code within the same organization is rejected.
    const dupCode = await agent.post('/api/v1/items').send(validItemPayload(organizationId, 'ITM-01-RENAMED'));
    expect(dupCode.status).toBe(409);
    expect(dupCode.body.errors).toEqual(expect.arrayContaining([expect.objectContaining({ field: 'itemCode' })]));

    // A minimum stock level greater than the maximum is rejected.
    const badRange = await agent
      .post('/api/v1/items')
      .send(validItemPayload(organizationId, 'ITM-BADRANGE', { minimumStockLevel: 100, maximumStockLevel: 10 }));
    expect(badRange.status).toBe(422);
    expect(badRange.body.errors).toEqual(expect.arrayContaining([expect.objectContaining({ field: 'maximumStockLevel' })]));

    // A malformed HSN/SAC code (not 4/6/8 digits) is rejected.
    const badHsn = await agent.post('/api/v1/items').send(validItemPayload(organizationId, 'ITM-BADHSN', { hsnCode: '123' }));
    expect(badHsn.status).toBe(422);
    expect(badHsn.body.errors).toEqual(expect.arrayContaining([expect.objectContaining({ field: 'hsnCode' })]));

    // A GST rate above 100 is rejected.
    const badGst = await agent.post('/api/v1/items').send(validItemPayload(organizationId, 'ITM-BADGST', { gstRatePercent: 150 }));
    expect(badGst.status).toBe(422);
    expect(badGst.body.errors).toEqual(expect.arrayContaining([expect.objectContaining({ field: 'gstRatePercent' })]));

    // Slab-based GST: a multi-tier set of slabs (an item may have more than two) is accepted and
    // round-trips correctly through the view endpoint, ordered by the submitted display order.
    const slabCreate = await agent.post('/api/v1/items').send(
      validItemPayload(organizationId, 'ITM-GSTSLAB', {
        gstRateType: 'slab',
        taxSlabs: [
          { minValue: 0, maxValue: 5000, gstPercent: 5 },
          { minValue: 5000, maxValue: 20000, gstPercent: 12 },
          { minValue: 20000, gstPercent: 18 },
        ],
      }),
    );
    expect(slabCreate.status).toBe(201);
    const slabItemId = slabCreate.body.data.item.id as string;
    const slabView = await agent.get(`/api/v1/items/${slabItemId}/view`);
    expect(slabView.status).toBe(200);
    expect(slabView.body.data.item.gstRateType).toBe('slab');
    expect(slabView.body.data.item.gstRatePercent).toBeNull();
    expect(slabView.body.data.item.taxSlabs).toHaveLength(3);
    expect(slabView.body.data.item.taxSlabs.map((slab: { gstPercent: string }) => Number(slab.gstPercent))).toEqual([5, 12, 18]);
    expect(Number(slabView.body.data.item.taxSlabs[2].minValue)).toBe(20000);
    expect(slabView.body.data.item.taxSlabs[2].maxValue).toBeNull();

    // Slab-based GST with no tax slabs at all is rejected.
    const incompleteSlab = await agent.post('/api/v1/items').send(validItemPayload(organizationId, 'ITM-BADSLAB', { gstRateType: 'slab' }));
    expect(incompleteSlab.status).toBe(422);
    expect(incompleteSlab.body.errors).toEqual(expect.arrayContaining([expect.objectContaining({ field: 'taxSlabs' })]));

    // A category belonging to a different organization is rejected.
    const { agent: otherAgent, organizationId: otherOrganizationId } = await registerLoginAndSetUpOrganization('other-org', 'ITM-OTHERORG');
    const otherCategoryResponse = await otherAgent.post('/api/v1/items/categories').send({ organizationId: otherOrganizationId, categoryName: 'Foreign' });
    const otherCategoryId = otherCategoryResponse.body.data.category.id;
    const badCategory = await agent.post('/api/v1/items').send(validItemPayload(organizationId, 'ITM-BADCAT', { itemCategoryId: otherCategoryId }));
    expect(badCategory.status).toBe(422);
    expect(badCategory.body.errors).toEqual(expect.arrayContaining([expect.objectContaining({ field: 'itemCategoryId' })]));

    // A non-numeric item id is rejected by path param validation before hitting the DB.
    expect((await agent.get('/api/v1/items/not-a-number/view')).status).toBe(422);
    expect((await agent.put('/api/v1/items/not-a-number').send(validItemPayload(organizationId, 'BADID-01'))).status).toBe(422);

    // An item cannot be activated while its parent organization is inactive; restore afterwards so
    // this doesn't affect any later assertions reusing the same organization.
    await pool.query(`UPDATE organizations SET organization_status = 'inactive' WHERE id = $1`, [organizationId]);
    const inactiveOrgAttempt = await agent.patch(`/api/v1/items/${itemId}/status`).send({ itemStatus: 'active' });
    expect(inactiveOrgAttempt.status).toBe(422);
    await pool.query(`UPDATE organizations SET organization_status = 'active' WHERE id = $1`, [organizationId]);
  });

  it('uploads, serves and reports an item image', async () => {
    if (!databaseAvailable) return;

    const { agent, organizationId } = await registerLoginAndSetUpOrganization('image', 'ITM-IMG');
    const createResponse = await agent.post('/api/v1/items').send(validItemPayload(organizationId, 'ITM-IMG-01'));
    const itemId: string = createResponse.body.data.item.id;

    // Smallest possible valid 1x1 PNG.
    const pngBuffer = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');

    const beforeView = await agent.get(`/api/v1/items/${itemId}/view`);
    expect(beforeView.body.data.item.hasImage).toBe(false);

    const noImageYet = await agent.get(`/api/v1/items/${itemId}/image`);
    expect(noImageYet.status).toBe(404);

    const uploadResponse = await agent.post(`/api/v1/items/${itemId}/image`).attach('image', pngBuffer, { filename: 'item.png', contentType: 'image/png' });
    expect(uploadResponse.status).toBe(200);

    const imageResponse = await agent.get(`/api/v1/items/${itemId}/image`);
    expect(imageResponse.status).toBe(200);
    expect(imageResponse.header['content-type']).toContain('image/png');

    const afterView = await agent.get(`/api/v1/items/${itemId}/view`);
    expect(afterView.body.data.item.hasImage).toBe(true);

    // A non-image file is rejected by its actual content, not by filename/Content-Type claims.
    const notAnImage = Buffer.from('this is not an image');
    const badUpload = await agent
      .post(`/api/v1/items/${itemId}/image`)
      .attach('image', notAnImage, { filename: 'item.png', contentType: 'image/png' });
    expect(badUpload.status).toBe(422);
  });
});
