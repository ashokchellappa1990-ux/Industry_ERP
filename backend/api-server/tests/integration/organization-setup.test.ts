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
let gstTaxTypeId = '';
let panTaxTypeId = '';
let tanTaxTypeId = '';
let individualEntityNatureId = '';
let companyEntityNatureId = '';
let registeredStatusId = '';

const testUserIds: string[] = [];

async function registerAndLogin(suffix: string) {
  const agent = request.agent(app);
  const email = `org-setup-${suffix}-${randomUUID().slice(0, 8)}@erp-platform.local`;
  const password = 'CorrectHorseBattery1!';

  const registerResponse = await agent.post('/api/v1/auth/register').send({
    username: `orgsetup${suffix}${randomUUID().slice(0, 6)}`,
    fullName: `Org Setup Test ${suffix}`,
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

function validOrganizationPayload(code: string) {
  return {
    organizationName: 'Rock Solid Crushers Pvt Ltd',
    organizationCode: code,
    organizationTypeId,
    industryTypeId,
    countryCode: 'IN',
    baseCurrencyCode: 'INR',
    timezone: 'Asia/Kolkata',
    dateFormat: 'DD-MM-YYYY',
    numberFormat: 'EN_IN',
    languageCode: 'en',
    taxRegistrations: [{ taxTypeId: gstTaxTypeId, registrationNumber: '29ABCDE1234F1ZW', registrationStatusId: registeredStatusId }],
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
    additionalContacts: [] as Array<{ contactPerson: string; email?: string; mobileNumber: string }>,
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
      pool.query<{ id: string }>(`SELECT id FROM common_masters WHERE master_type = 'TAX_TYPE' AND master_code = 'IN-GST'`),
      pool.query<{ id: string }>(`SELECT id FROM common_masters WHERE master_type = 'TAX_REGISTRATION_STATUS' AND master_code = 'REGISTERED'`),
      pool.query<{ id: string }>(`SELECT id FROM common_masters WHERE master_type = 'TAX_TYPE' AND master_code = 'IN-PAN'`),
      pool.query<{ id: string }>(`SELECT id FROM common_masters WHERE master_type = 'TAX_TYPE' AND master_code = 'IN-TAN'`),
      pool.query<{ id: string }>(`SELECT id FROM common_masters WHERE master_type = 'ENTITY_NATURE' AND master_code = 'INDIVIDUAL'`),
      pool.query<{ id: string }>(`SELECT id FROM common_masters WHERE master_type = 'ENTITY_NATURE' AND master_code = 'COMPANY'`),
    ]);

    organizationTypeId = lookups[0].rows[0].id;
    industryTypeId = lookups[1].rows[0].id;
    tnStateId = lookups[2].rows[0].id;
    registeredOfficeId = lookups[3].rows[0].id;
    gstTaxTypeId = lookups[4].rows[0].id;
    registeredStatusId = lookups[5].rows[0].id;
    panTaxTypeId = lookups[6].rows[0].id;
    tanTaxTypeId = lookups[7].rows[0].id;
    individualEntityNatureId = lookups[8].rows[0].id;
    companyEntityNatureId = lookups[9].rows[0].id;
  }
});

afterAll(async () => {
  if (databaseAvailable && testUserIds.length > 0) {
    // Child-to-parent deletion order, respecting the FK graph.
    const tenantRows = await pool.query<{ tenant_id: string }>(
      `SELECT tenant_id FROM user_tenant_memberships WHERE user_id = ANY($1::bigint[])`,
      [testUserIds],
    );
    const tenantIds = tenantRows.rows.map((row) => row.tenant_id);

    await pool.query(`DELETE FROM user_organization_memberships WHERE user_id = ANY($1::bigint[])`, [testUserIds]);
    await pool.query(`DELETE FROM user_tenant_memberships WHERE user_id = ANY($1::bigint[])`, [testUserIds]);

    if (tenantIds.length > 0) {
      // Shared addresses/contacts/tax_registrations rows are removed automatically via
      // ON DELETE CASCADE from their owner FK once organizations itself is deleted below.
      await pool.query(`DELETE FROM organizations WHERE tenant_id = ANY($1::bigint[])`, [tenantIds]);
      await pool.query(`DELETE FROM tenants WHERE id = ANY($1::bigint[])`, [tenantIds]);
    }

    await pool.query(`DELETE FROM user_credentials WHERE user_id = ANY($1::bigint[])`, [testUserIds]);
    await pool.query(`DELETE FROM users WHERE id = ANY($1::bigint[])`, [testUserIds]);
  }
  await closePool();
});

describe('Organization setup (requires a reachable PostgreSQL database)', () => {
  it('rejects organization creation without an authenticated session', async () => {
    if (!databaseAvailable) {
      console.warn('Skipping: no reachable PostgreSQL database for integration tests');
      return;
    }

    const response = await request(app).post('/api/v1/organizations').send(validOrganizationPayload('NOAUTH'));
    expect(response.status).toBe(401);
  });

  it('creates a tenant, organization, tax registration, addresses, additional contacts and both memberships in one transaction', async () => {
    if (!databaseAvailable) return;

    const { agent, userId } = await registerAndLogin('happy');

    const beforeResponse = await agent.get('/api/v1/organizations/current');
    expect(beforeResponse.body.data.organization).toBeNull();

    const beforeListResponse = await agent.get('/api/v1/organizations');
    expect(beforeListResponse.status).toBe(200);
    expect(beforeListResponse.body.data.organizations).toEqual([]);

    const beforeEditResponse = await agent.get('/api/v1/organizations/current/edit');
    expect(beforeEditResponse.body.data.organization).toBeNull();

    const beforeViewResponse = await agent.get('/api/v1/organizations/current/view');
    expect(beforeViewResponse.body.data.organization).toBeNull();

    const updateBeforeSetupResponse = await agent.put('/api/v1/organizations/current').send(validOrganizationPayload('RSC-NOORG'));
    expect(updateBeforeSetupResponse.status).toBe(404);

    const payload = validOrganizationPayload('RSC-HAPPY');
    payload.additionalContacts = [{ contactPerson: 'Priya Singh', email: 'priya@rocksolidcrushers.example', mobileNumber: '+919876500033' }];

    const createResponse = await agent.post('/api/v1/organizations').send(payload);
    expect(createResponse.status).toBe(201);
    expect(createResponse.body.data.organization.organizationCode).toBe('RSC-HAPPY');
    expect(createResponse.body.data.organization.organizationTypeName).toBe('Private Limited');
    expect(createResponse.body.data.organization.industryTypeName).toBe('Crusher');

    const afterCreateEditResponse = await agent.get('/api/v1/organizations/current/edit');
    expect(afterCreateEditResponse.status).toBe(200);
    const editDetail = afterCreateEditResponse.body.data.organization;
    expect(editDetail.organizationCode).toBe('RSC-HAPPY');
    expect(editDetail.organizationTypeId).toBe(organizationTypeId);
    expect(editDetail.taxRegistrations).toHaveLength(1);
    expect(editDetail.taxRegistrations[0].registrationNumber).toBe('29ABCDE1234F1ZW');
    expect(editDetail.addresses).toHaveLength(1);
    expect(editDetail.addresses[0].city).toBe('Chennai');
    expect(editDetail.additionalContacts).toHaveLength(1);
    expect(editDetail.additionalContacts[0].contactPerson).toBe('Priya Singh');
    expect(editDetail.hasLogo).toBe(false);

    const viewResponse = await agent.get('/api/v1/organizations/current/view');
    expect(viewResponse.status).toBe(200);
    const viewDetail = viewResponse.body.data.organization;
    expect(viewDetail.organizationCode).toBe('RSC-HAPPY');
    expect(viewDetail.organizationTypeName).toBe('Private Limited');
    expect(viewDetail.industryTypeName).toBe('Crusher');
    expect(viewDetail.countryName).toBeTruthy();
    expect(viewDetail.baseCurrencyName).toBeTruthy();
    expect(viewDetail.taxRegistrations).toHaveLength(1);
    expect(viewDetail.taxRegistrations[0].taxTypeName).toBeTruthy();
    expect(viewDetail.taxRegistrations[0].registrationNumber).toBe('29ABCDE1234F1ZW');
    expect(viewDetail.addresses).toHaveLength(1);
    expect(viewDetail.addresses[0].city).toBe('Chennai');
    expect(viewDetail.addresses[0].stateName).toBeTruthy();
    expect(viewDetail.addresses[0].isPrimary).toBe(true);
    expect(viewDetail.additionalContacts).toHaveLength(1);
    expect(viewDetail.additionalContacts[0].contactPerson).toBe('Priya Singh');

    const afterResponse = await agent.get('/api/v1/organizations/current');
    expect(afterResponse.body.data.organization.organizationCode).toBe('RSC-HAPPY');

    const afterListResponse = await agent.get('/api/v1/organizations');
    expect(afterListResponse.status).toBe(200);
    expect(afterListResponse.body.data.organizations).toHaveLength(1);
    const listed = afterListResponse.body.data.organizations[0];
    expect(listed.organizationCode).toBe('RSC-HAPPY');
    expect(listed.city).toBe('Chennai');
    expect(listed.stateName).toBeTruthy();
    expect(listed.primaryContactPerson).toBe('Ashok Kumar');

    const tenantMembership = await pool.query('SELECT tenant_id FROM user_tenant_memberships WHERE user_id = $1', [userId]);
    const orgMembership = await pool.query<{ organization_id: string; role_id: string }>(
      'SELECT organization_id, role_id FROM user_organization_memberships WHERE user_id = $1',
      [userId],
    );
    expect(tenantMembership.rows).toHaveLength(1);
    expect(orgMembership.rows).toHaveLength(1);

    const assignedRole = await pool.query<{ role_code: string }>('SELECT role_code FROM roles WHERE id = $1', [
      orgMembership.rows[0].role_id,
    ]);
    expect(assignedRole.rows[0].role_code).toBe('ADMIN');

    const taxRegistrations = await pool.query('SELECT registration_number FROM tax_registrations WHERE organization_id = $1', [
      orgMembership.rows[0].organization_id,
    ]);
    expect(taxRegistrations.rows).toHaveLength(1);
    expect(taxRegistrations.rows[0].registration_number).toBe('29ABCDE1234F1ZW');

    const addresses = await pool.query('SELECT is_primary FROM addresses WHERE organization_id = $1', [
      orgMembership.rows[0].organization_id,
    ]);
    expect(addresses.rows).toHaveLength(1);
    expect(addresses.rows[0].is_primary).toBe(true);

    // Only the additional (non-primary) contact - the primary inline contact (Ashok Kumar) is its
    // own separate is_primary = true row in the same shared table.
    const contacts = await pool.query('SELECT contact_person, mobile_number FROM contacts WHERE organization_id = $1 AND is_primary = false', [
      orgMembership.rows[0].organization_id,
    ]);
    expect(contacts.rows).toHaveLength(1);
    expect(contacts.rows[0].contact_person).toBe('Priya Singh');
    expect(contacts.rows[0].mobile_number).toBe('+919876500033');

    const updatePayload = validOrganizationPayload('RSC-HAPPY-UPD');
    updatePayload.organizationName = 'Rock Solid Crushers Renamed Pvt Ltd';
    updatePayload.addresses[0].city = 'Coimbatore';
    updatePayload.additionalContacts = [{ contactPerson: 'Kiran Rao', mobileNumber: '+919876500044' }];
    (updatePayload as typeof updatePayload & { organizationStatus: string }).organizationStatus = 'inactive';

    const updateResponse = await agent.put('/api/v1/organizations/current').send(updatePayload);
    expect(updateResponse.status).toBe(200);
    expect(updateResponse.body.data.organization.organizationCode).toBe('RSC-HAPPY-UPD');
    expect(updateResponse.body.data.organization.organizationName).toBe('Rock Solid Crushers Renamed Pvt Ltd');
    expect(updateResponse.body.data.organization.organizationStatus).toBe('inactive');

    const afterUpdateEditResponse = await agent.get('/api/v1/organizations/current/edit');
    const updatedDetail = afterUpdateEditResponse.body.data.organization;
    expect(updatedDetail.id).toBe(editDetail.id);
    expect(updatedDetail.addresses).toHaveLength(1);
    expect(updatedDetail.addresses[0].city).toBe('Coimbatore');
    expect(updatedDetail.additionalContacts).toHaveLength(1);
    expect(updatedDetail.additionalContacts[0].contactPerson).toBe('Kiran Rao');
    expect(updatedDetail.organizationStatus).toBe('inactive');

    const updatedAddressRows = await pool.query('SELECT city FROM addresses WHERE organization_id = $1', [
      orgMembership.rows[0].organization_id,
    ]);
    expect(updatedAddressRows.rows).toHaveLength(1);
    expect(updatedAddressRows.rows[0].city).toBe('Coimbatore');

    const updatedContactRows = await pool.query('SELECT contact_person FROM contacts WHERE organization_id = $1 AND is_primary = false', [
      orgMembership.rows[0].organization_id,
    ]);
    expect(updatedContactRows.rows).toHaveLength(1);
    expect(updatedContactRows.rows[0].contact_person).toBe('Kiran Rao');

    const statusRow = await pool.query('SELECT organization_status FROM organizations WHERE id = $1', [orgMembership.rows[0].organization_id]);
    expect(statusRow.rows[0].organization_status).toBe('inactive');

    // Omitting organizationStatus on a later update must leave it untouched, not silently
    // reactivate an organization that was deliberately deactivated.
    const secondUpdatePayload = validOrganizationPayload('RSC-HAPPY-UPD');
    const secondUpdateResponse = await agent.put('/api/v1/organizations/current').send(secondUpdatePayload);
    expect(secondUpdateResponse.status).toBe(200);
    expect(secondUpdateResponse.body.data.organization.organizationStatus).toBe('inactive');

    // --- Indian GSTIN/PAN/TAN validation ---
    // Reuses this same already-set-up organization/agent via further updates (rather than
    // registering fresh users) - the register endpoint is rate-limited to 5 attempts per 15
    // minutes for this whole test file, and the 5 existing tests below already use all of them.
    // The GSTIN fixtures are generated from scratch with the published checksum algorithm (not
    // copied from a real, possibly-wrong "example" GSTIN found online) - see the sibling unit test
    // (tests/unit/indian-tax-id.validator.test.ts) for the same approach applied in isolation.
    // '33' is Tamil Nadu's GST state code (seeded by migration 040); 'ABCPE1234F' is a structurally
    // valid PAN whose 4th character ('P') is the "Individual" holder category. Unlike the other
    // three modules, there is no duplicate-PAN-within-organization case here: an organization has
    // no parent organization to scope such a check within.
    const VALID_PAN = 'ABCPE1234F';
    const VALID_GSTIN = '33ABCPE1234F1ZI';
    const VALID_TAN = 'ABCD12345E';

    const validTaxPayload = validOrganizationPayload('RSC-HAPPY-UPD');
    (validTaxPayload as typeof validTaxPayload & { entityNatureId: string }).entityNatureId = individualEntityNatureId;
    validTaxPayload.taxRegistrations = [
      { taxTypeId: panTaxTypeId, registrationNumber: VALID_PAN.toLowerCase(), registrationStatusId: registeredStatusId },
      { taxTypeId: gstTaxTypeId, registrationNumber: `  ${VALID_GSTIN.toLowerCase()}  `, registrationStatusId: registeredStatusId },
      { taxTypeId: tanTaxTypeId, registrationNumber: VALID_TAN.toLowerCase(), registrationStatusId: registeredStatusId },
    ];
    const validTaxResponse = await agent.put('/api/v1/organizations/current').send(validTaxPayload);
    expect(validTaxResponse.status).toBe(200);
    expect(validTaxResponse.body.meta).toBeNull();

    const afterValidTaxEdit = await agent.get('/api/v1/organizations/current/edit');
    const taxRegistrationsAfterValid: Array<{ taxTypeId: string; registrationNumber: string }> = afterValidTaxEdit.body.data.organization.taxRegistrations;
    expect(taxRegistrationsAfterValid.find((tax) => tax.taxTypeId === panTaxTypeId)?.registrationNumber).toBe(VALID_PAN);
    expect(taxRegistrationsAfterValid.find((tax) => tax.taxTypeId === gstTaxTypeId)?.registrationNumber).toBe(VALID_GSTIN);
    expect(taxRegistrationsAfterValid.find((tax) => tax.taxTypeId === tanTaxTypeId)?.registrationNumber).toBe(VALID_TAN);

    // Wrong-length GSTIN.
    const shortGstinPayload = validOrganizationPayload('RSC-HAPPY-UPD');
    shortGstinPayload.taxRegistrations = [{ taxTypeId: gstTaxTypeId, registrationNumber: VALID_GSTIN.slice(0, 14), registrationStatusId: registeredStatusId }];
    const shortGstinResponse = await agent.put('/api/v1/organizations/current').send(shortGstinPayload);
    expect(shortGstinResponse.status).toBe(422);
    expect(shortGstinResponse.body.errors).toEqual(
      expect.arrayContaining([expect.objectContaining({ field: 'taxRegistrations.0.registrationNumber' })]),
    );

    // Invalid GSTIN checksum digit.
    const corruptedChecksum = VALID_GSTIN.slice(0, 14) + (VALID_GSTIN[14] === 'A' ? 'B' : 'A');
    const badChecksumPayload = validOrganizationPayload('RSC-HAPPY-UPD');
    badChecksumPayload.taxRegistrations = [{ taxTypeId: gstTaxTypeId, registrationNumber: corruptedChecksum, registrationStatusId: registeredStatusId }];
    const badChecksumResponse = await agent.put('/api/v1/organizations/current').send(badChecksumPayload);
    expect(badChecksumResponse.status).toBe(422);
    expect(badChecksumResponse.body.errors).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ field: 'taxRegistrations.0.registrationNumber', message: expect.stringContaining('checksum') }),
      ]),
    );

    // GSTIN with an unrecognized GST state code ('00' is not seeded by migration 040).
    const badStateGstinPayload = validOrganizationPayload('RSC-HAPPY-UPD');
    badStateGstinPayload.taxRegistrations = [
      { taxTypeId: gstTaxTypeId, registrationNumber: '00' + VALID_GSTIN.slice(2), registrationStatusId: registeredStatusId },
    ];
    const badStateGstinResponse = await agent.put('/api/v1/organizations/current').send(badStateGstinPayload);
    expect(badStateGstinResponse.status).toBe(422);
    expect(badStateGstinResponse.body.errors).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ field: 'taxRegistrations.0.registrationNumber', message: expect.stringContaining('state code') }),
      ]),
    );

    // GSTIN whose embedded PAN (characters 3-12) does not match the separately entered PAN.
    const mismatchedPanPayload = validOrganizationPayload('RSC-HAPPY-UPD');
    mismatchedPanPayload.taxRegistrations = [
      { taxTypeId: panTaxTypeId, registrationNumber: 'ZZZHE9999Z', registrationStatusId: registeredStatusId },
      { taxTypeId: gstTaxTypeId, registrationNumber: VALID_GSTIN, registrationStatusId: registeredStatusId },
    ];
    const mismatchedPanResponse = await agent.put('/api/v1/organizations/current').send(mismatchedPanPayload);
    expect(mismatchedPanResponse.status).toBe(422);
    expect(mismatchedPanResponse.body.errors).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ field: 'taxRegistrations.1.registrationNumber', message: expect.stringContaining('embedded PAN') }),
      ]),
    );

    // PAN with an unrecognized 4th-character holder category ('X' is not one of the ten
    // government-defined PAN holder category letters).
    const badCategoryPanPayload = validOrganizationPayload('RSC-HAPPY-UPD');
    badCategoryPanPayload.taxRegistrations = [{ taxTypeId: panTaxTypeId, registrationNumber: 'ABCXE1234F', registrationStatusId: registeredStatusId }];
    const badCategoryPanResponse = await agent.put('/api/v1/organizations/current').send(badCategoryPanPayload);
    expect(badCategoryPanResponse.status).toBe(422);
    expect(badCategoryPanResponse.body.errors).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ field: 'taxRegistrations.0.registrationNumber', message: expect.stringContaining('holder category') }),
      ]),
    );

    // Wrong-length TAN.
    const shortTanPayload = validOrganizationPayload('RSC-HAPPY-UPD');
    shortTanPayload.taxRegistrations = [{ taxTypeId: tanTaxTypeId, registrationNumber: VALID_TAN.slice(0, 9), registrationStatusId: registeredStatusId }];
    const shortTanResponse = await agent.put('/api/v1/organizations/current').send(shortTanPayload);
    expect(shortTanResponse.status).toBe(422);
    expect(shortTanResponse.body.errors).toEqual(
      expect.arrayContaining([expect.objectContaining({ field: 'taxRegistrations.0.registrationNumber' })]),
    );

    // PAN holder category ('P', Individual) does not match the declared Nature of Entity (Company)
    // - a non-blocking warning, not a rejection.
    const mismatchWarningPayload = validOrganizationPayload('RSC-HAPPY-UPD');
    (mismatchWarningPayload as typeof mismatchWarningPayload & { entityNatureId: string }).entityNatureId = companyEntityNatureId;
    mismatchWarningPayload.taxRegistrations = [{ taxTypeId: panTaxTypeId, registrationNumber: VALID_PAN, registrationStatusId: registeredStatusId }];
    const mismatchWarningResponse = await agent.put('/api/v1/organizations/current').send(mismatchWarningPayload);
    expect(mismatchWarningResponse.status).toBe(200);
    expect(mismatchWarningResponse.body.meta.warnings).toEqual([expect.stringContaining('Nature of Entity')]);
  });

  it('rejects a second organization setup for a user who already has one', async () => {
    if (!databaseAvailable) return;

    const { agent } = await registerAndLogin('dup');

    const first = await agent.post('/api/v1/organizations').send(validOrganizationPayload('RSC-DUP1'));
    expect(first.status).toBe(201);

    const second = await agent.post('/api/v1/organizations').send(validOrganizationPayload('RSC-DUP2'));
    expect(second.status).toBe(409);
  });

  it('rejects an inactive/nonexistent industry type id', async () => {
    if (!databaseAvailable) return;

    const { agent } = await registerAndLogin('badindustry');

    const payload = validOrganizationPayload('RSC-BADIND');
    payload.industryTypeId = '999999999';

    const response = await agent.post('/api/v1/organizations').send(payload);
    expect(response.status).toBe(422);
    expect(response.body.errors).toEqual(expect.arrayContaining([expect.objectContaining({ field: 'industryTypeId' })]));
  });

  it('rejects a state that does not belong to the selected address country', async () => {
    if (!databaseAvailable) return;

    const { agent } = await registerAndLogin('badstate');

    const usStateLookup = await pool.query<{ id: string }>(
      `SELECT id FROM common_masters WHERE master_type = 'STATE' AND country_code != 'IN' LIMIT 1`,
    );

    const payload = validOrganizationPayload('RSC-BADSTATE');
    // Tamil Nadu (IN) is not a valid state for a US address - whether or not a non-IN STATE
    // record exists yet, this must still be rejected as a country/state mismatch.
    payload.addresses[0].countryCode = 'US';
    if (usStateLookup.rows[0]) {
      payload.addresses[0].stateId = usStateLookup.rows[0].id;
    }

    const response = await agent.post('/api/v1/organizations').send(payload);
    expect(response.status).toBe(422);
    expect(response.body.errors).toEqual(expect.arrayContaining([expect.objectContaining({ field: 'addresses.0.stateId' })]));
  });

  it('rejects anonymous access to the organizations list', async () => {
    if (!databaseAvailable) return;

    const anonymous = await request(app).get('/api/v1/organizations');
    expect(anonymous.status).toBe(401);
  });

  it('requires a registration number for a tax type that mandates one', async () => {
    if (!databaseAvailable) return;

    const { agent } = await registerAndLogin('notaxnum');

    const payload = validOrganizationPayload('RSC-NOTAXNUM');
    payload.taxRegistrations = [{ taxTypeId: gstTaxTypeId, registrationStatusId: registeredStatusId } as unknown as (typeof payload.taxRegistrations)[number]];

    const response = await agent.post('/api/v1/organizations').send(payload);
    expect(response.status).toBe(422);
    expect(response.body.errors).toEqual(
      expect.arrayContaining([expect.objectContaining({ field: 'taxRegistrations.0.registrationNumber' })]),
    );
  });

  it('rejects an unauthenticated update request', async () => {
    if (!databaseAvailable) return;

    const response = await request(app).put('/api/v1/organizations/current').send(validOrganizationPayload('RSC-UPDNOAUTH'));
    expect(response.status).toBe(401);
  });

  it('rejects an unauthenticated view-detail request', async () => {
    if (!databaseAvailable) return;

    const response = await request(app).get('/api/v1/organizations/current/view');
    expect(response.status).toBe(401);
  });
});
