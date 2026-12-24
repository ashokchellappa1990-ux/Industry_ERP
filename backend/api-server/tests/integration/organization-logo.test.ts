import { randomUUID } from 'node:crypto';
import { promises as fs } from 'node:fs';
import path from 'node:path';
import request from 'supertest';
import { createApp } from '../../src/app';
import { checkDatabaseHealth, closePool, pool } from '../../src/core/database/pool/pool';

const app = createApp();

const UPLOAD_ROOT = path.join(__dirname, '..', '..', 'uploads', 'organizations');

const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const PNG_BUFFER = Buffer.concat([PNG_SIGNATURE, Buffer.from('fake-png-body')]);
const NOT_AN_IMAGE_BUFFER = Buffer.from('this is definitely not an image');

let databaseAvailable = false;
let organizationTypeId = '';
let industryTypeId = '';
let tnStateId = '';
let registeredOfficeId = '';

const testUserIds: string[] = [];
const createdOrganizationIds: string[] = [];

async function registerAndLogin(suffix: string) {
  const agent = request.agent(app);
  const email = `org-logo-${suffix}-${randomUUID().slice(0, 8)}@erp-platform.local`;
  const password = 'CorrectHorseBattery1!';

  const registerResponse = await agent.post('/api/v1/auth/register').send({
    username: `orglogo${suffix}${randomUUID().slice(0, 6)}`,
    fullName: `Org Logo Test ${suffix}`,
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

async function createOrganization(agent: ReturnType<typeof request.agent>, code: string) {
  const response = await agent.post('/api/v1/organizations').send({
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

  expect(response.status).toBe(201);
  createdOrganizationIds.push(response.body.data.organization.id);
  return response.body.data.organization.id as string;
}

beforeAll(async () => {
  databaseAvailable = await checkDatabaseHealth();

  if (databaseAvailable) {
    const lookups = await Promise.all([
      pool.query<{ id: string }>(
        `SELECT id FROM common_masters WHERE master_type = 'ORGANIZATION_TYPE' AND master_code = 'PRIVATE_LIMITED'`,
      ),
      pool.query<{ id: string }>(`SELECT id FROM common_masters WHERE master_type = 'INDUSTRY_TYPE' AND master_code = 'CRUSHER'`),
      pool.query<{ id: string }>(`SELECT id FROM common_masters WHERE master_type = 'STATE' AND master_code = 'IN-TN'`),
      pool.query<{ id: string }>(
        `SELECT id FROM common_masters WHERE master_type = 'ADDRESS_TYPE' AND master_code = 'REGISTERED_OFFICE'`,
      ),
    ]);

    organizationTypeId = lookups[0].rows[0].id;
    industryTypeId = lookups[1].rows[0].id;
    tnStateId = lookups[2].rows[0].id;
    registeredOfficeId = lookups[3].rows[0].id;
  }
});

afterAll(async () => {
  if (databaseAvailable && testUserIds.length > 0) {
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

  await Promise.all(
    createdOrganizationIds.map((organizationId) =>
      fs.rm(path.join(UPLOAD_ROOT, organizationId), { recursive: true, force: true }),
    ),
  );

  await closePool();
});

describe('Organization logo upload (requires a reachable PostgreSQL database)', () => {
  it('rejects logo upload/retrieval without an authenticated session', async () => {
    if (!databaseAvailable) {
      console.warn('Skipping: no reachable PostgreSQL database for integration tests');
      return;
    }

    const uploadResponse = await request(app)
      .post('/api/v1/organizations/current/logo')
      .attach('logo', PNG_BUFFER, 'logo.png');
    expect(uploadResponse.status).toBe(401);

    const getResponse = await request(app).get('/api/v1/organizations/current/logo');
    expect(getResponse.status).toBe(401);
  });

  it('returns 404 when no organization has been set up yet', async () => {
    if (!databaseAvailable) return;

    const { agent } = await registerAndLogin('noorg');

    const uploadResponse = await agent.post('/api/v1/organizations/current/logo').attach('logo', PNG_BUFFER, 'logo.png');
    expect(uploadResponse.status).toBe(404);

    const getResponse = await agent.get('/api/v1/organizations/current/logo');
    expect(getResponse.status).toBe(404);
  });

  it('returns 404 when the organization has no logo uploaded yet', async () => {
    if (!databaseAvailable) return;

    const { agent } = await registerAndLogin('nologo');
    await createOrganization(agent, 'RSC-NOLOGO');

    const getResponse = await agent.get('/api/v1/organizations/current/logo');
    expect(getResponse.status).toBe(404);
  });

  it('rejects a file that is not actually an image, regardless of its claimed type', async () => {
    if (!databaseAvailable) return;

    const { agent } = await registerAndLogin('fake');
    await createOrganization(agent, 'RSC-FAKEIMG');

    const response = await agent
      .post('/api/v1/organizations/current/logo')
      .attach('logo', NOT_AN_IMAGE_BUFFER, { filename: 'logo.png', contentType: 'image/png' });

    expect(response.status).toBe(422);
    expect(response.body.errors).toEqual(expect.arrayContaining([expect.objectContaining({ field: 'logo' })]));
  });

  it('rejects a file larger than 5 MB', async () => {
    if (!databaseAvailable) return;

    const { agent } = await registerAndLogin('toobig');
    await createOrganization(agent, 'RSC-TOOBIG');

    const oversized = Buffer.concat([PNG_SIGNATURE, Buffer.alloc(5 * 1024 * 1024)]);
    const response = await agent.post('/api/v1/organizations/current/logo').attach('logo', oversized, 'logo.png');

    expect(response.status).toBe(422);
    expect(response.body.errors).toEqual(expect.arrayContaining([expect.objectContaining({ field: 'logo' })]));
  });

  it('uploads a valid PNG logo, serves it back by its real detected content type, then replaces it with a JPEG', async () => {
    if (!databaseAvailable) return;

    const { agent } = await registerAndLogin('happy');
    const organizationId = await createOrganization(agent, 'RSC-LOGOHAPPY');

    const uploadResponse = await agent.post('/api/v1/organizations/current/logo').attach('logo', PNG_BUFFER, 'logo.png');
    expect(uploadResponse.status).toBe(200);

    const getResponse = await agent.get('/api/v1/organizations/current/logo');
    expect(getResponse.status).toBe(200);
    expect(getResponse.headers['content-type']).toBe('image/png');
    expect(Buffer.compare(getResponse.body as Buffer, PNG_BUFFER)).toBe(0);

    const stored = await pool.query<{ logo_file_name: string; logo_mime_type: string; logo_size_bytes: number }>(
      'SELECT logo_file_name, logo_mime_type, logo_size_bytes FROM organizations WHERE id = $1',
      [organizationId],
    );
    expect(stored.rows[0].logo_file_name).toBe('logo.png');
    expect(stored.rows[0].logo_mime_type).toBe('image/png');
    expect(stored.rows[0].logo_size_bytes).toBe(PNG_BUFFER.length);

    // Replacing the logo (same agent/org, no extra registration) must overwrite rather than add to it.
    const jpegBuffer = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff]), Buffer.from('fake-jpeg-body')]);
    const secondUpload = await agent.post('/api/v1/organizations/current/logo').attach('logo', jpegBuffer, 'logo.jpg');
    expect(secondUpload.status).toBe(200);

    const getAfterReplace = await agent.get('/api/v1/organizations/current/logo');
    expect(getAfterReplace.headers['content-type']).toBe('image/jpeg');
    expect(Buffer.compare(getAfterReplace.body as Buffer, jpegBuffer)).toBe(0);
  });
});
