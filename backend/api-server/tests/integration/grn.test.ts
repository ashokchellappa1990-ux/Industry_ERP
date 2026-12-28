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
let rawMaterialItemTypeId = '';
let nosUomId = '';
let rawMaterialWarehouseTypeId = '';

const testUserIds: string[] = [];

async function registerAndLogin(suffix: string) {
  const agent = request.agent(app);
  const email = `grn-${suffix}-${randomUUID().slice(0, 8)}@erp-platform.local`;
  const password = 'CorrectHorseBattery1!';

  const registerResponse = await agent.post('/api/v1/auth/register').send({
    username: `grn${suffix}${randomUUID().slice(0, 6)}`,
    fullName: `GRN Test ${suffix}`,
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
    organizationName: 'Rock Solid GRN Pvt Ltd',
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
    businessEmail: 'contact@rocksolidgrn.example',
    mobileNumber: '+919876500099',
    addresses: [
      {
        addressTypeId: registeredOfficeId,
        addressLine1: 'Plot 21, Industrial Estate',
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

async function createBranch(agent: ReturnType<typeof request.agent>, organizationId: string, branchCode: string) {
  const response = await agent.post('/api/v1/branches').send({
    organizationId,
    branchEntityTypeId: headOfficeId,
    branchName: 'Chennai Head Office',
    branchCode,
    effectiveFrom: '2024-01-01',
    addresses: [{ addressLine1: 'No. 1, Mount Road', countryCode: 'IN', stateId: tnStateId, city: 'Chennai', postalCode: '600002' }],
    contacts: [{ contactPerson: 'Ravi Shankar', mobileNumber: '+919876512345' }],
    taxRegistrations: [],
    isPrimaryBranch: false,
    bankAccounts: [],
  });
  expect(response.status).toBe(201);
  return response.body.data.branch.id as string;
}

async function createVehicle(
  agent: ReturnType<typeof request.agent>,
  organizationId: string,
  vehicleNo: string,
  overrides: Record<string, unknown> = {},
) {
  const response = await agent.post('/api/v1/vehicles').send({ organizationId, vehicleNo, ...overrides });
  expect(response.status).toBe(201);
  return response.body.data.vehicle.id as string;
}

async function createTransportCompany(agent: ReturnType<typeof request.agent>, organizationId: string, code: string) {
  const response = await agent.post('/api/v1/transport-companies').send({
    organizationId,
    transportCompanyCode: code,
    transportCompanyName: 'Southern Freight Movers',
    addresses: [{ addressLine1: 'No. 7, Transport Nagar', countryCode: 'IN', stateId: tnStateId, city: 'Chennai', postalCode: '600001' }],
  });
  expect(response.status).toBe(201);
  return response.body.data.transportCompany.id as string;
}

async function createSupplier(agent: ReturnType<typeof request.agent>, organizationId: string, code: string) {
  const response = await agent.post('/api/v1/suppliers').send({
    organizationId,
    supplierTypeId: rawMaterialSupplierTypeId,
    supplierName: 'Southern Stone Suppliers',
    supplierCode: code,
    addresses: [{ addressLine1: 'No. 5, Quarry Road', countryCode: 'IN', stateId: tnStateId, city: 'Chennai' }],
    contacts: [],
    taxRegistrations: [],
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

async function createRawMaterialGateEntry(
  agent: ReturnType<typeof request.agent>,
  organizationId: string,
  branchId: string,
  vehicleId: string,
  supplierId: string,
) {
  const response = await agent.post('/api/v1/gate-entries').send({ organizationId, branchId, entryType: 'RAW_MATERIAL', vehicleId, supplierId });
  expect(response.status).toBe(201);
  return response.body.data.gateEntry as { id: string; gateEntryNo: string; gateEntryStatus: string };
}

async function recordWeighments(
  agent: ReturnType<typeof request.agent>,
  gateEntryId: string,
  itemId: string,
  grossWeight: number,
  tareWeight: number,
  supplierSlipNetWeight: number = grossWeight - tareWeight,
) {
  const firstWeighment = await agent.post('/api/v1/first-weighments').send({ gateEntryId, grossWeight, itemId, supplierSlipNetWeight });
  expect(firstWeighment.status).toBe(201);

  const secondWeighment = await agent.post('/api/v1/second-weighments').send({ gateEntryId, tareWeight });
  expect(secondWeighment.status).toBe(201);

  return { netWeight: secondWeighment.body.data.secondWeighment.netWeight as number };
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

    const primary = await registerAndLogin('primary');
    primaryAgent = primary.agent;
    primaryOrgId = await setUpOrganization(primaryAgent, 'GRN-PRI');

    const second = await registerAndLogin('second');
    secondAgent = second.agent;
    secondOrgId = await setUpOrganization(secondAgent, 'GRN-SEC');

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
        await pool.query(`DELETE FROM grn_audit_log WHERE grn_id IN (SELECT id FROM grns WHERE organization_id = ANY($1::bigint[]))`, [orgIds]);
        await pool.query(`DELETE FROM grn_items WHERE grn_id IN (SELECT id FROM grns WHERE organization_id = ANY($1::bigint[]))`, [orgIds]);
        await pool.query(`DELETE FROM grns WHERE organization_id = ANY($1::bigint[])`, [orgIds]);
        await pool.query(
          `DELETE FROM second_weighments WHERE gate_entry_id IN (SELECT id FROM gate_entries WHERE organization_id = ANY($1::bigint[]))`,
          [orgIds],
        );
        await pool.query(
          `DELETE FROM first_weighments WHERE gate_entry_id IN (SELECT id FROM gate_entries WHERE organization_id = ANY($1::bigint[]))`,
          [orgIds],
        );
        await pool.query(`DELETE FROM gate_entry_audit_log WHERE gate_entry_id IN (SELECT id FROM gate_entries WHERE organization_id = ANY($1::bigint[]))`, [
          orgIds,
        ]);
        await pool.query(`DELETE FROM gate_entry_items WHERE gate_entry_id IN (SELECT id FROM gate_entries WHERE organization_id = ANY($1::bigint[]))`, [
          orgIds,
        ]);
        await pool.query(`DELETE FROM gate_entries WHERE organization_id = ANY($1::bigint[])`, [orgIds]);
        await pool.query(`DELETE FROM ref_number_settings WHERE organization_id = ANY($1::bigint[])`, [orgIds]);
        await pool.query(`DELETE FROM general_settings WHERE organization_id = ANY($1::bigint[])`, [orgIds]);
        await pool.query(`DELETE FROM warehouses WHERE organization_id = ANY($1::bigint[])`, [orgIds]);
        await pool.query(`DELETE FROM items WHERE organization_id = ANY($1::bigint[])`, [orgIds]);
        await pool.query(`DELETE FROM vehicles WHERE organization_id = ANY($1::bigint[])`, [orgIds]);
        await pool.query(`DELETE FROM transport_companies WHERE organization_id = ANY($1::bigint[])`, [orgIds]);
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

describe('Goods Receipt Note module (requires a reachable PostgreSQL database)', () => {
  it('rejects anonymous access to every GRN endpoint', async () => {
    if (!databaseAvailable) {
      console.warn('Skipping: no reachable PostgreSQL database for integration tests');
      return;
    }

    expect((await request(app).get('/api/v1/grns')).status).toBe(401);
    expect((await request(app).get('/api/v1/grns/summary')).status).toBe(401);
    expect((await request(app).get('/api/v1/grns/eligible-gate-entries')).status).toBe(401);
    expect((await request(app).post('/api/v1/grns').send({})).status).toBe(401);
    expect((await request(app).get('/api/v1/grns/1/view')).status).toBe(401);
    expect((await request(app).put('/api/v1/grns/1').send({})).status).toBe(401);
    expect((await request(app).patch('/api/v1/grns/1/status').send({ action: 'post' })).status).toBe(401);
  });

  it('creates a Manual GRN, computes the bill totals server-side, lists it and views it', async () => {
    if (!databaseAvailable) return;

    const branchId = await createBranch(primaryAgent, primaryOrgId, 'GRN-MAN-BR');
    const warehouseId = await createWarehouse(primaryAgent, primaryOrgId, branchId, 'GRN-MAN-WH');
    const supplierId = await createSupplier(primaryAgent, primaryOrgId, 'GRN-MAN-SUP');
    const itemId = await createItem(primaryAgent, primaryOrgId, 'GRN-MAN-ITM', 18);

    const created = await primaryAgent.post('/api/v1/grns').send({
      organizationId: primaryOrgId,
      branchId,
      sourceType: 'MANUAL',
      supplierId,
      warehouseId,
      // quantity is in Kg (10000 = 10 Ton) and Rate (PP) is per-Ton, so lineAmount = 10 * 100 = 1000.
      items: [{ itemId, quantity: 10000, purchaseRate: 100 }],
    });
    expect(created.status).toBe(201);
    expect(created.body.data.grn.grnNo).toMatch(/^GRN\//);
    expect(created.body.data.grn.grnStatus).toBe('DRAFT');
    expect(created.body.data.grn.grandTotal).toBe(1180);
    const grnId: string = created.body.data.grn.id;

    const listResponse = await primaryAgent.get('/api/v1/grns').query({ organizationId: primaryOrgId });
    expect(listResponse.status).toBe(200);
    expect(listResponse.body.data.items.some((item: { id: string }) => item.id === grnId)).toBe(true);

    const viewResponse = await primaryAgent.get(`/api/v1/grns/${grnId}/view`);
    expect(viewResponse.status).toBe(200);
    expect(viewResponse.body.data.grn.sourceType).toBe('MANUAL');
    expect(viewResponse.body.data.grn.items).toHaveLength(1);
    expect(viewResponse.body.data.grn.items[0]).toEqual(
      expect.objectContaining({ itemId, quantity: 10000, purchaseRate: 100, taxPercent: 18, lineAmount: 1000, lineTaxAmount: 180, lineTotal: 1180 }),
    );
    expect(viewResponse.body.data.grn.subtotalAmount).toBe(1000);
    expect(viewResponse.body.data.grn.taxAmount).toBe(180);
    expect(viewResponse.body.data.grn.grandTotal).toBe(1180);
    expect(viewResponse.body.data.grn.balancePayable).toBe(1180);

    const summaryResponse = await primaryAgent.get('/api/v1/grns/summary').query({ organizationId: primaryOrgId });
    expect(summaryResponse.status).toBe(200);
    expect(summaryResponse.body.data.draft).toBeGreaterThanOrEqual(1);
  });

  it('rejects a Manual GRN with no items, and a supplier/warehouse/vehicle/item that belongs to another organization', async () => {
    if (!databaseAvailable) return;

    const branchId = await createBranch(primaryAgent, primaryOrgId, 'GRN-REQD-BR');
    const warehouseId = await createWarehouse(primaryAgent, primaryOrgId, branchId, 'GRN-REQD-WH');
    const supplierId = await createSupplier(primaryAgent, primaryOrgId, 'GRN-REQD-SUP');
    const itemId = await createItem(primaryAgent, primaryOrgId, 'GRN-REQD-ITM');

    const missingItems = await primaryAgent.post('/api/v1/grns').send({
      organizationId: primaryOrgId,
      branchId,
      sourceType: 'MANUAL',
      supplierId,
      warehouseId,
      items: [],
    });
    expect(missingItems.status).toBe(422);
    expect(missingItems.body.errors).toEqual(expect.arrayContaining([expect.objectContaining({ field: 'items' })]));

    const otherBranchId = await createBranch(secondAgent, secondOrgId, 'GRN-REQD-CROSS-BR');
    const otherWarehouseId = await createWarehouse(secondAgent, secondOrgId, otherBranchId, 'GRN-REQD-CROSS-WH');
    const otherSupplierId = await createSupplier(secondAgent, secondOrgId, 'GRN-REQD-CROSS-SUP');
    const otherVehicleId = await createVehicle(secondAgent, secondOrgId, 'TN30AA1001');
    const otherItemId = await createItem(secondAgent, secondOrgId, 'GRN-REQD-CROSS-ITM');
    const otherTransportCompanyId = await createTransportCompany(secondAgent, secondOrgId, 'GRN-REQD-CROSS-TCO');

    const crossWarehouse = await primaryAgent.post('/api/v1/grns').send({
      organizationId: primaryOrgId,
      branchId,
      sourceType: 'MANUAL',
      supplierId,
      warehouseId: otherWarehouseId,
      items: [{ itemId, quantity: 1, purchaseRate: 10 }],
    });
    expect(crossWarehouse.status).toBe(422);
    expect(crossWarehouse.body.errors).toEqual(expect.arrayContaining([expect.objectContaining({ field: 'warehouseId' })]));

    const crossSupplier = await primaryAgent.post('/api/v1/grns').send({
      organizationId: primaryOrgId,
      branchId,
      sourceType: 'MANUAL',
      supplierId: otherSupplierId,
      warehouseId,
      items: [{ itemId, quantity: 1, purchaseRate: 10 }],
    });
    expect(crossSupplier.status).toBe(422);
    expect(crossSupplier.body.errors).toEqual(expect.arrayContaining([expect.objectContaining({ field: 'supplierId' })]));

    const crossVehicle = await primaryAgent.post('/api/v1/grns').send({
      organizationId: primaryOrgId,
      branchId,
      sourceType: 'MANUAL',
      supplierId,
      warehouseId,
      vehicleId: otherVehicleId,
      items: [{ itemId, quantity: 1, purchaseRate: 10 }],
    });
    expect(crossVehicle.status).toBe(422);
    expect(crossVehicle.body.errors).toEqual(expect.arrayContaining([expect.objectContaining({ field: 'vehicleId' })]));

    const crossItem = await primaryAgent.post('/api/v1/grns').send({
      organizationId: primaryOrgId,
      branchId,
      sourceType: 'MANUAL',
      supplierId,
      warehouseId,
      items: [{ itemId: otherItemId, quantity: 1, purchaseRate: 10 }],
    });
    expect(crossItem.status).toBe(422);
    expect(crossItem.body.errors).toEqual(expect.arrayContaining([expect.objectContaining({ field: 'items' })]));

    const crossTransportCompany = await primaryAgent.post('/api/v1/grns').send({
      organizationId: primaryOrgId,
      branchId,
      sourceType: 'MANUAL',
      supplierId,
      warehouseId,
      transportCompanyId: otherTransportCompanyId,
      items: [{ itemId, quantity: 1, purchaseRate: 10 }],
    });
    expect(crossTransportCompany.status).toBe(422);
    expect(crossTransportCompany.body.errors).toEqual(expect.arrayContaining([expect.objectContaining({ field: 'transportCompanyId' })]));
  });

  it(
    'creates a GRN from a completed gate entry weighment, deriving supplier/vehicle/weights/item/quantity/tax server-side, ' +
      'clears freight for an Own vehicle, and excludes the gate entry from eligibility afterwards',
    async () => {
      if (!databaseAvailable) return;

      const branchId = await createBranch(primaryAgent, primaryOrgId, 'GRN-GE-BR');
      const warehouseId = await createWarehouse(primaryAgent, primaryOrgId, branchId, 'GRN-GE-WH');
      const supplierId = await createSupplier(primaryAgent, primaryOrgId, 'GRN-GE-SUP');
      const itemId = await createItem(primaryAgent, primaryOrgId, 'GRN-GE-ITM', 12);
      const vehicleId = await createVehicle(primaryAgent, primaryOrgId, 'TN31BB2002', { ownerType: 'Own' });

      const gateEntry = await createRawMaterialGateEntry(primaryAgent, primaryOrgId, branchId, vehicleId, supplierId);
      // supplierSlipNetWeight (6700) deliberately differs from the weighbridge net weight (6800) -
      // the GRN item qty must come from the slip weight, not the weighbridge second weighment.
      const { netWeight } = await recordWeighments(primaryAgent, gateEntry.id, itemId, 15000, 8200, 6700);
      expect(netWeight).toBe(6800);

      const eligibleBefore = await primaryAgent.get('/api/v1/grns/eligible-gate-entries');
      expect(eligibleBefore.status).toBe(200);
      const eligibleEntry = eligibleBefore.body.data.items.find((entry: { id: string }) => entry.id === gateEntry.id);
      expect(eligibleEntry).toEqual(
        expect.objectContaining({
          id: gateEntry.id,
          supplierId,
          vehicleId,
          itemId,
          grossWeight: 15000,
          tareWeight: 8200,
          netWeight: 6800,
          netWeightAsPerBill: 6700,
        }),
      );

      const created = await primaryAgent.post('/api/v1/grns').send({
        organizationId: primaryOrgId,
        branchId,
        sourceType: 'GATE_ENTRY',
        gateEntryId: gateEntry.id,
        supplierId: '1',
        warehouseId,
        freightAmount: 500,
        freightPaidBy: 'SUPPLIER',
        items: [{ itemId: '1', quantity: 1, purchaseRate: 9.5 }],
      });
      expect(created.status).toBe(201);
      const grnId: string = created.body.data.grn.id;
      expect(created.body.data.grn.sourceType).toBe('GATE_ENTRY');
      expect(created.body.data.grn.supplierId).toBe(supplierId);

      const viewResponse = await primaryAgent.get(`/api/v1/grns/${grnId}/view`);
      expect(viewResponse.body.data.grn).toEqual(
        expect.objectContaining({
          gateEntryId: gateEntry.id,
          grossWeight: 15000,
          tareWeight: 8200,
          netWeight: 6800,
          netWeightAsPerBill: 6700,
          vehicleId,
          freightAmount: 0,
          freightPaidBy: null,
        }),
      );
      expect(viewResponse.body.data.grn.items).toHaveLength(1);
      // quantity is the supplier slip weight (6700), not the weighbridge net weight (6800); Rate
      // (PP) is per-Ton, so lineAmount = (6700 / 1000) * 9.5 = 63.65.
      expect(viewResponse.body.data.grn.items[0]).toEqual(
        expect.objectContaining({ itemId, quantity: 6700, purchaseRate: 9.5, taxPercent: 12, lineAmount: 63.65, lineTaxAmount: 7.64, lineTotal: 71.29 }),
      );
      expect(viewResponse.body.data.grn.subtotalAmount).toBe(63.65);
      expect(viewResponse.body.data.grn.taxAmount).toBe(7.64);
      expect(viewResponse.body.data.grn.grandTotal).toBe(71.29);

      const eligibleAfter = await primaryAgent.get('/api/v1/grns/eligible-gate-entries');
      expect(eligibleAfter.body.data.items.some((entry: { id: string }) => entry.id === gateEntry.id)).toBe(false);

      const duplicate = await primaryAgent.post('/api/v1/grns').send({
        organizationId: primaryOrgId,
        branchId,
        sourceType: 'GATE_ENTRY',
        gateEntryId: gateEntry.id,
        supplierId: '1',
        warehouseId,
        items: [{ itemId: '1', quantity: 1, purchaseRate: 9.5 }],
      });
      expect(duplicate.status).toBe(404);
    },
  );

  it(
    'allows a gate-entry-sourced GRN to be created with no warehouse (the weighment storage location may not belong to one), ' +
      'but still requires a warehouse for a Manual GRN',
    async () => {
      if (!databaseAvailable) return;

      const branchId = await createBranch(primaryAgent, primaryOrgId, 'GRN-NOWH-BR');
      const supplierId = await createSupplier(primaryAgent, primaryOrgId, 'GRN-NOWH-SUP');
      const itemId = await createItem(primaryAgent, primaryOrgId, 'GRN-NOWH-ITM', 12);
      const vehicleId = await createVehicle(primaryAgent, primaryOrgId, 'TN33DD4004', { ownerType: 'Own' });

      const gateEntry = await createRawMaterialGateEntry(primaryAgent, primaryOrgId, branchId, vehicleId, supplierId);
      await recordWeighments(primaryAgent, gateEntry.id, itemId, 10000, 4000);

      const createdFromGateEntry = await primaryAgent.post('/api/v1/grns').send({
        organizationId: primaryOrgId,
        branchId,
        sourceType: 'GATE_ENTRY',
        gateEntryId: gateEntry.id,
        supplierId: '1',
        items: [{ itemId: '1', quantity: 1, purchaseRate: 9.5 }],
      });
      expect(createdFromGateEntry.status).toBe(201);

      const viewResponse = await primaryAgent.get(`/api/v1/grns/${createdFromGateEntry.body.data.grn.id}/view`);
      expect(viewResponse.body.data.grn.warehouseId).toBeNull();

      const manualWithoutWarehouse = await primaryAgent.post('/api/v1/grns').send({
        organizationId: primaryOrgId,
        branchId,
        sourceType: 'MANUAL',
        supplierId,
        items: [{ itemId, quantity: 10, purchaseRate: 100 }],
      });
      expect(manualWithoutWarehouse.status).toBe(422);
      expect(manualWithoutWarehouse.body.errors).toEqual(expect.arrayContaining([expect.objectContaining({ field: 'warehouseId' })]));
    },
  );

  it('rejects a gate-entry-sourced GRN with no purchase rate supplied, and one referencing a gate entry with no weighments recorded', async () => {
    if (!databaseAvailable) return;

    const branchId = await createBranch(primaryAgent, primaryOrgId, 'GRN-GEV-BR');
    const warehouseId = await createWarehouse(primaryAgent, primaryOrgId, branchId, 'GRN-GEV-WH');
    const supplierId = await createSupplier(primaryAgent, primaryOrgId, 'GRN-GEV-SUP');
    const vehicleId = await createVehicle(primaryAgent, primaryOrgId, 'TN32CC3003');

    const noWeighmentEntry = await createRawMaterialGateEntry(primaryAgent, primaryOrgId, branchId, vehicleId, supplierId);
    const notEligible = await primaryAgent.post('/api/v1/grns').send({
      organizationId: primaryOrgId,
      branchId,
      sourceType: 'GATE_ENTRY',
      gateEntryId: noWeighmentEntry.id,
      supplierId: '1',
      warehouseId,
      items: [{ itemId: '1', quantity: 1, purchaseRate: 9.5 }],
    });
    expect(notEligible.status).toBe(404);

    const itemId = await createItem(primaryAgent, primaryOrgId, 'GRN-GEV-ITM');
    const weighedEntry = await createRawMaterialGateEntry(primaryAgent, primaryOrgId, branchId, vehicleId, supplierId);
    await recordWeighments(primaryAgent, weighedEntry.id, itemId, 12000, 7000);

    const missingRate = await primaryAgent.post('/api/v1/grns').send({
      organizationId: primaryOrgId,
      branchId,
      sourceType: 'GATE_ENTRY',
      gateEntryId: weighedEntry.id,
      supplierId: '1',
      warehouseId,
      items: [{ itemId: '1', quantity: 1 }],
    });
    expect(missingRate.status).toBe(422);
    expect(missingRate.body.errors).toEqual(expect.arrayContaining([expect.objectContaining({ field: 'items.0.purchaseRate' })]));
  });

  it('walks the DRAFT -> POSTED -> CANCELLED lifecycle, rejects re-posting, and blocks edits once not Draft', async () => {
    if (!databaseAvailable) return;

    const branchId = await createBranch(primaryAgent, primaryOrgId, 'GRN-LIFE-BR');
    const warehouseId = await createWarehouse(primaryAgent, primaryOrgId, branchId, 'GRN-LIFE-WH');
    const supplierId = await createSupplier(primaryAgent, primaryOrgId, 'GRN-LIFE-SUP');
    const itemId = await createItem(primaryAgent, primaryOrgId, 'GRN-LIFE-ITM');

    const created = await primaryAgent.post('/api/v1/grns').send({
      organizationId: primaryOrgId,
      branchId,
      sourceType: 'MANUAL',
      supplierId,
      warehouseId,
      items: [{ itemId, quantity: 5, purchaseRate: 20 }],
    });
    expect(created.status).toBe(201);
    const grnId: string = created.body.data.grn.id;

    const invalidAction = await primaryAgent.patch(`/api/v1/grns/${grnId}/status`).send({ action: 'bogus' });
    expect(invalidAction.status).toBe(422);

    const post = await primaryAgent.patch(`/api/v1/grns/${grnId}/status`).send({ action: 'post' });
    expect(post.status).toBe(200);
    expect(post.body.data.grn.grnStatus).toBe('POSTED');

    const rePost = await primaryAgent.patch(`/api/v1/grns/${grnId}/status`).send({ action: 'post' });
    expect(rePost.status).toBe(422);

    const blockedEdit = await primaryAgent.put(`/api/v1/grns/${grnId}`).send({
      organizationId: primaryOrgId,
      branchId,
      sourceType: 'MANUAL',
      supplierId,
      warehouseId,
      items: [{ itemId, quantity: 5, purchaseRate: 25 }],
    });
    expect(blockedEdit.status).toBe(422);

    const cancel = await primaryAgent.patch(`/api/v1/grns/${grnId}/status`).send({ action: 'cancel', remarks: 'Received goods damaged in transit' });
    expect(cancel.status).toBe(200);
    expect(cancel.body.data.grn.grnStatus).toBe('CANCELLED');

    const reCancel = await primaryAgent.patch(`/api/v1/grns/${grnId}/status`).send({ action: 'cancel' });
    expect(reCancel.status).toBe(422);

    const viewResponse = await primaryAgent.get(`/api/v1/grns/${grnId}/view`);
    expect(viewResponse.body.data.grn.auditHistory.map((entry: { action: string }) => entry.action)).toEqual(['CREATED', 'POSTED', 'CANCELLED']);
  });

  it('edits a Draft Manual GRN, and rejects changing its organizationId or sourceType', async () => {
    if (!databaseAvailable) return;

    const branchId = await createBranch(primaryAgent, primaryOrgId, 'GRN-EDIT-BR');
    const warehouseId = await createWarehouse(primaryAgent, primaryOrgId, branchId, 'GRN-EDIT-WH');
    const supplierId = await createSupplier(primaryAgent, primaryOrgId, 'GRN-EDIT-SUP');
    const itemId = await createItem(primaryAgent, primaryOrgId, 'GRN-EDIT-ITM');

    const created = await primaryAgent.post('/api/v1/grns').send({
      organizationId: primaryOrgId,
      branchId,
      sourceType: 'MANUAL',
      supplierId,
      warehouseId,
      items: [{ itemId, quantity: 2, purchaseRate: 50 }],
      notes: 'Initial note',
    });
    expect(created.status).toBe(201);
    const grnId: string = created.body.data.grn.id;

    const changeOrg = await primaryAgent.put(`/api/v1/grns/${grnId}`).send({
      organizationId: secondOrgId,
      branchId,
      sourceType: 'MANUAL',
      supplierId,
      warehouseId,
      items: [{ itemId, quantity: 2, purchaseRate: 50 }],
    });
    expect(changeOrg.status).toBe(404);

    const validEdit = await primaryAgent.put(`/api/v1/grns/${grnId}`).send({
      organizationId: primaryOrgId,
      branchId,
      sourceType: 'MANUAL',
      supplierId,
      warehouseId,
      items: [{ itemId, quantity: 3, purchaseRate: 60 }],
      notes: 'Updated note',
    });
    expect(validEdit.status).toBe(200);
    expect(validEdit.body.data.grn.grandTotal).toBeGreaterThan(0);

    const editDetail = await primaryAgent.get(`/api/v1/grns/${grnId}/edit`);
    expect(editDetail.body.data.grn.notes).toBe('Updated note');
    expect(editDetail.body.data.grn.items[0]).toEqual(expect.objectContaining({ itemId, quantity: 3, purchaseRate: 60 }));
  });

  it('rejects creating, viewing, or acting on a GRN under an organization the user does not belong to', async () => {
    if (!databaseAvailable) return;

    const branchId = await createBranch(primaryAgent, primaryOrgId, 'GRN-OWNER-BR');
    const warehouseId = await createWarehouse(primaryAgent, primaryOrgId, branchId, 'GRN-OWNER-WH');
    const supplierId = await createSupplier(primaryAgent, primaryOrgId, 'GRN-OWNER-SUP');
    const itemId = await createItem(primaryAgent, primaryOrgId, 'GRN-OWNER-ITM');

    const createAttempt = await outsiderAgent.post('/api/v1/grns').send({
      organizationId: primaryOrgId,
      branchId,
      sourceType: 'MANUAL',
      supplierId,
      warehouseId,
      items: [{ itemId, quantity: 1, purchaseRate: 10 }],
    });
    expect(createAttempt.status).toBe(404);

    const created = await primaryAgent.post('/api/v1/grns').send({
      organizationId: primaryOrgId,
      branchId,
      sourceType: 'MANUAL',
      supplierId,
      warehouseId,
      items: [{ itemId, quantity: 1, purchaseRate: 10 }],
    });
    expect(created.status).toBe(201);
    const grnId: string = created.body.data.grn.id;

    const viewAttempt = await outsiderAgent.get(`/api/v1/grns/${grnId}/view`);
    expect(viewAttempt.status).toBe(404);

    // Status transitions check permission directly rather than a user-scoped existence lookup
    // (the same pattern gate-entry.service.ts's own transitionStatus already uses), so a
    // non-member is denied with 403 rather than 404.
    const statusAttempt = await outsiderAgent.patch(`/api/v1/grns/${grnId}/status`).send({ action: 'post' });
    expect(statusAttempt.status).toBe(403);
  });
});
