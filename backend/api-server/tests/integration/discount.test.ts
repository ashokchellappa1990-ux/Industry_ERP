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
let rawMaterialItemTypeId = '';
let nosUomId = '';
let retailCustomerTypeId = '';

const testUserIds: string[] = [];

async function registerAndLogin(suffix: string) {
  const agent = request.agent(app);
  const email = `discount-${suffix}-${randomUUID().slice(0, 8)}@erp-platform.local`;
  const password = 'CorrectHorseBattery1!';

  const registerResponse = await agent.post('/api/v1/auth/register').send({
    username: `disc${suffix}${randomUUID().slice(0, 6)}`,
    fullName: `Discount Test ${suffix}`,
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

async function createItem(agent: ReturnType<typeof request.agent>, organizationId: string, itemCode: string) {
  const response = await agent.post('/api/v1/items').send({
    organizationId,
    itemTypeId: rawMaterialItemTypeId,
    baseUomId: nosUomId,
    itemCode,
    itemName: '20mm Aggregate',
    isStockItem: true,
  });
  expect(response.status).toBe(201);
  return response.body.data.item.id as string;
}

async function createCustomer(agent: ReturnType<typeof request.agent>, organizationId: string, customerCode: string) {
  const response = await agent.post('/api/v1/customers').send({
    organizationId,
    customerTypeId: retailCustomerTypeId,
    customerName: 'Southern Stone Buyers',
    customerCode,
    addresses: [
      {
        addressLine1: 'No. 5, Market Road',
        countryCode: 'IN',
        stateId: tnStateId,
        city: 'Chennai',
      },
    ],
    contacts: [],
    taxRegistrations: [],
    bankAccounts: [],
  });
  expect(response.status).toBe(201);
  return response.body.data.customer.id as string;
}

function validDiscountPayload(organizationId: string, discountCode: string, overrides: Record<string, unknown> = {}) {
  return {
    organizationId,
    discountScope: 'general',
    discountCode,
    discountName: 'Festival Season Discount',
    discountValueType: 'percentage',
    discountValue: 10,
    effectiveFrom: '2026-01-01',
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
      pool.query<{ id: string }>(`SELECT id FROM common_masters WHERE master_type = 'ITEM_TYPE' AND master_code = 'RAW_MATERIAL'`),
      pool.query<{ id: string }>(`SELECT id FROM common_masters WHERE master_type = 'UOM' AND master_code = 'NOS'`),
      pool.query<{ id: string }>(`SELECT id FROM common_masters WHERE master_type = 'CUSTOMER_TYPE' AND master_code = 'RETAIL'`),
    ]);

    organizationTypeId = lookups[0].rows[0].id;
    industryTypeId = lookups[1].rows[0].id;
    tnStateId = lookups[2].rows[0].id;
    registeredOfficeId = lookups[3].rows[0].id;
    rawMaterialItemTypeId = lookups[4].rows[0].id;
    nosUomId = lookups[5].rows[0].id;
    retailCustomerTypeId = lookups[6].rows[0].id;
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
        await pool.query(`DELETE FROM discounts WHERE organization_id = ANY($1::bigint[])`, [orgIds]);
        await pool.query(`DELETE FROM customers WHERE organization_id = ANY($1::bigint[])`, [orgIds]);
        await pool.query(`DELETE FROM items WHERE organization_id = ANY($1::bigint[])`, [orgIds]);
      }
      await pool.query(`DELETE FROM organizations WHERE tenant_id = ANY($1::bigint[])`, [tenantIds]);
      await pool.query(`DELETE FROM tenants WHERE id = ANY($1::bigint[])`, [tenantIds]);
    }

    await pool.query(`DELETE FROM user_credentials WHERE user_id = ANY($1::bigint[])`, [testUserIds]);
    await pool.query(`DELETE FROM users WHERE id = ANY($1::bigint[])`, [testUserIds]);
  }
  await closePool();
});

describe('Discount Master module (requires a reachable PostgreSQL database)', () => {
  it('rejects discount creation without an authenticated session', async () => {
    if (!databaseAvailable) {
      console.warn('Skipping: no reachable PostgreSQL database for integration tests');
      return;
    }

    const response = await request(app).post('/api/v1/discounts').send(validDiscountPayload('1', 'NOAUTH'));
    expect(response.status).toBe(401);
  });

  it('rejects anonymous access to the discount list and summary', async () => {
    if (!databaseAvailable) return;

    expect((await request(app).get('/api/v1/discounts')).status).toBe(401);
    expect((await request(app).get('/api/v1/discounts/summary')).status).toBe(401);
  });

  it('creates, lists, views, edits and updates status for a general-scope percentage discount', async () => {
    if (!databaseAvailable) return;

    const { agent, organizationId } = await registerLoginAndSetUpOrganization('general', 'DSC-GEN');

    const createResponse = await agent.post('/api/v1/discounts').send(validDiscountPayload(organizationId, 'DISC-GEN-01'));
    expect(createResponse.status).toBe(201);
    const discountId = createResponse.body.data.discount.id as string;

    const listResponse = await agent.get('/api/v1/discounts').query({ organizationId });
    expect(listResponse.status).toBe(200);
    expect(listResponse.body.data.items.some((item: { id: string }) => item.id === discountId)).toBe(true);

    const viewResponse = await agent.get(`/api/v1/discounts/${discountId}/view`);
    expect(viewResponse.status).toBe(200);
    expect(viewResponse.body.data.discount.discountScope).toBe('general');
    expect(viewResponse.body.data.discount.discountValueType).toBe('percentage');
    expect(Number(viewResponse.body.data.discount.discountValue)).toBe(10);
    expect(viewResponse.body.data.discount.currencyCode).toBeNull();

    const editResponse = await agent.get(`/api/v1/discounts/${discountId}/edit`);
    expect(editResponse.status).toBe(200);
    expect(editResponse.body.data.discount.discountCode).toBe('DISC-GEN-01');

    const updateResponse = await agent.put(`/api/v1/discounts/${discountId}`).send(
      validDiscountPayload(organizationId, 'DISC-GEN-01', { discountName: 'Festival Season Discount - Updated', discountValue: 15 }),
    );
    expect(updateResponse.status).toBe(200);

    const statusResponse = await agent.patch(`/api/v1/discounts/${discountId}/status`).send({ discountStatus: 'inactive' });
    expect(statusResponse.status).toBe(200);
    expect(statusResponse.body.data.discount.discountStatus).toBe('inactive');
  });

  it('creates customer, item and customer+item scoped discounts, each requiring the matching references', async () => {
    if (!databaseAvailable) return;

    const { agent, organizationId } = await registerLoginAndSetUpOrganization('scopes', 'DSC-SCO');
    const customerId = await createCustomer(agent, organizationId, 'CUS-DSC-01');
    const itemId = await createItem(agent, organizationId, 'ITM-DSC-01');

    const customerDiscount = await agent.post('/api/v1/discounts').send(
      validDiscountPayload(organizationId, 'DISC-CUS-01', { discountScope: 'customer', customerId }),
    );
    expect(customerDiscount.status).toBe(201);

    const itemDiscount = await agent.post('/api/v1/discounts').send(
      validDiscountPayload(organizationId, 'DISC-ITM-01', { discountScope: 'item', itemId }),
    );
    expect(itemDiscount.status).toBe(201);

    const customerItemDiscount = await agent.post('/api/v1/discounts').send(
      validDiscountPayload(organizationId, 'DISC-CUSITM-01', { discountScope: 'customer_item', customerId, itemId }),
    );
    expect(customerItemDiscount.status).toBe(201);

    // Missing the reference(s) the scope requires is a validation error, not a server error.
    const missingCustomer = await agent.post('/api/v1/discounts').send(validDiscountPayload(organizationId, 'DISC-BAD-01', { discountScope: 'customer' }));
    expect(missingCustomer.status).toBe(422);
    expect(missingCustomer.body.errors).toEqual(expect.arrayContaining([expect.objectContaining({ field: 'customerId' })]));

    const missingItem = await agent.post('/api/v1/discounts').send(validDiscountPayload(organizationId, 'DISC-BAD-02', { discountScope: 'item' }));
    expect(missingItem.status).toBe(422);
    expect(missingItem.body.errors).toEqual(expect.arrayContaining([expect.objectContaining({ field: 'itemId' })]));

    // Setting a reference the scope does not need is also rejected.
    const extraCustomer = await agent.post('/api/v1/discounts').send(
      validDiscountPayload(organizationId, 'DISC-BAD-03', { discountScope: 'general', customerId }),
    );
    expect(extraCustomer.status).toBe(422);
    expect(extraCustomer.body.errors).toEqual(expect.arrayContaining([expect.objectContaining({ field: 'customerId' })]));
  });

  it('supports a flat amount discount with currency, and rejects a flat amount without currency', async () => {
    if (!databaseAvailable) return;

    const { agent, organizationId } = await registerLoginAndSetUpOrganization('flat', 'DSC-FLT');

    const flatDiscount = await agent.post('/api/v1/discounts').send(
      validDiscountPayload(organizationId, 'DISC-FLAT-01', { discountValueType: 'flat_amount', discountValue: 500, currencyCode: 'INR' }),
    );
    expect(flatDiscount.status).toBe(201);
    const viewResponse = await agent.get(`/api/v1/discounts/${flatDiscount.body.data.discount.id}/view`);
    expect(viewResponse.body.data.discount.currencyCode).toBe('INR');

    const missingCurrency = await agent.post('/api/v1/discounts').send(
      validDiscountPayload(organizationId, 'DISC-FLAT-02', { discountValueType: 'flat_amount', discountValue: 500 }),
    );
    expect(missingCurrency.status).toBe(422);
    expect(missingCurrency.body.errors).toEqual(expect.arrayContaining([expect.objectContaining({ field: 'currencyCode' })]));

    const percentageOverHundred = await agent.post('/api/v1/discounts').send(validDiscountPayload(organizationId, 'DISC-FLAT-03', { discountValue: 150 }));
    expect(percentageOverHundred.status).toBe(422);
    expect(percentageOverHundred.body.errors).toEqual(expect.arrayContaining([expect.objectContaining({ field: 'discountValue' })]));
  });

  it('enforces at most one active discount per scope/customer/item combination', async () => {
    if (!databaseAvailable) return;

    const { agent, organizationId } = await registerLoginAndSetUpOrganization('conflict', 'DSC-CON');
    const customerId = await createCustomer(agent, organizationId, 'CUS-DSC-02');

    const first = await agent.post('/api/v1/discounts').send(validDiscountPayload(organizationId, 'DISC-CONF-01', { discountScope: 'customer', customerId }));
    expect(first.status).toBe(201);

    const duplicate = await agent.post('/api/v1/discounts').send(validDiscountPayload(organizationId, 'DISC-CONF-02', { discountScope: 'customer', customerId }));
    expect(duplicate.status).toBe(409);

    // Deactivating the first frees up the combination for a new active discount.
    await agent.patch(`/api/v1/discounts/${first.body.data.discount.id}/status`).send({ discountStatus: 'inactive' });
    const afterDeactivation = await agent.post('/api/v1/discounts').send(
      validDiscountPayload(organizationId, 'DISC-CONF-03', { discountScope: 'customer', customerId }),
    );
    expect(afterDeactivation.status).toBe(201);
  });

  it('rejects a discount code that already exists under the same organization', async () => {
    if (!databaseAvailable) return;

    const { agent, organizationId } = await registerLoginAndSetUpOrganization('dupcode', 'DSC-DUP');

    const first = await agent.post('/api/v1/discounts').send(validDiscountPayload(organizationId, 'DISC-DUPCODE'));
    expect(first.status).toBe(201);

    const duplicate = await agent.post('/api/v1/discounts').send(
      validDiscountPayload(organizationId, 'DISC-DUPCODE', { discountScope: 'item', itemId: await createItem(agent, organizationId, 'ITM-DSC-02') }),
    );
    expect(duplicate.status).toBe(409);
  });
});
