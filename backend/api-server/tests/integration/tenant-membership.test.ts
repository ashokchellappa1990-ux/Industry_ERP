import { randomUUID } from 'node:crypto';
import { checkDatabaseHealth, closePool, pool } from '../../src/core/database/pool/pool';

let databaseAvailable = false;
let organizationTypeId = '';
let industryTypeId = '';
let memberRoleId = '';

const testUserIds: string[] = [];
const testTenantIds: string[] = [];

async function createTestUser(label: string): Promise<string> {
  const result = await pool.query<{ id: string }>(
    `INSERT INTO users (username, email, mobile_number, full_name, account_status)
     VALUES ($1, $2, $3, $4, 'active')
     RETURNING id`,
    [
      `tmtest-${label}-${randomUUID().slice(0, 8)}`,
      `tmtest-${label}-${randomUUID().slice(0, 8)}@erp-platform.local`,
      `+1${Math.floor(1_000_000_000 + Math.random() * 8_999_999_999)}`,
      `Tenant Membership Test ${label}`,
    ],
  );
  const id = result.rows[0].id;
  testUserIds.push(id);
  return id;
}

async function createTestTenant(code: string): Promise<string> {
  const result = await pool.query<{ id: string }>(
    `INSERT INTO tenants (tenant_code, tenant_name) VALUES ($1, $2) RETURNING id`,
    [`TMTEST-${code}-${randomUUID().slice(0, 8)}`, `Tenant Membership Test Tenant ${code}`],
  );
  const id = result.rows[0].id;
  testTenantIds.push(id);
  return id;
}

async function createTestOrganization(tenantId: string, code: string): Promise<string> {
  const result = await pool.query<{ id: string }>(
    `INSERT INTO organizations (
       tenant_id, organization_code, organization_name, organization_type_id, industry_type_id,
       country_code, base_currency_code, timezone, date_format, number_format, language_code
     )
     VALUES ($1, $2, $3, $4, $5, 'IN', 'INR', 'Asia/Kolkata', 'DD-MM-YYYY', 'EN_IN', 'en')
     RETURNING id`,
    [tenantId, code, `Org ${code}`, organizationTypeId, industryTypeId],
  );
  return result.rows[0].id;
}

beforeAll(async () => {
  databaseAvailable = await checkDatabaseHealth();

  if (databaseAvailable) {
    const orgType = await pool.query<{ id: string }>(
      `SELECT id FROM common_masters WHERE master_type = 'ORGANIZATION_TYPE' AND master_code = 'PRIVATE_LIMITED'`,
    );
    const industryType = await pool.query<{ id: string }>(
      `SELECT id FROM common_masters WHERE master_type = 'INDUSTRY_TYPE' AND master_code = 'CRUSHER'`,
    );
    const memberRole = await pool.query<{ id: string }>(`SELECT id FROM roles WHERE role_code = 'MEMBER'`);
    organizationTypeId = orgType.rows[0].id;
    industryTypeId = industryType.rows[0].id;
    memberRoleId = memberRole.rows[0].id;
  }
});

afterAll(async () => {
  if (databaseAvailable) {
    // Child-to-parent deletion order, respecting the FK graph.
    await pool.query(
      `DELETE FROM user_organization_memberships WHERE user_id = ANY($1::bigint[])`,
      [testUserIds],
    );
    await pool.query(
      `DELETE FROM user_tenant_memberships WHERE user_id = ANY($1::bigint[])`,
      [testUserIds],
    );
    await pool.query(`DELETE FROM organizations WHERE tenant_id = ANY($1::bigint[])`, [testTenantIds]);
    await pool.query(`DELETE FROM tenants WHERE id = ANY($1::bigint[])`, [testTenantIds]);
    await pool.query(`DELETE FROM users WHERE id = ANY($1::bigint[])`, [testUserIds]);
  }
  await closePool();
});

describe('Multi-tenant database foundation (requires a reachable PostgreSQL database)', () => {
  it('creates a user with no tenant or organization at all', async () => {
    if (!databaseAvailable) {
      console.warn('Skipping: no reachable PostgreSQL database for integration tests');
      return;
    }

    const userId = await createTestUser('standalone');
    const result = await pool.query<{ account_status: string }>(
      'SELECT account_status FROM users WHERE id = $1',
      [userId],
    );

    expect(result.rows[0].account_status).toBe('active');
  });

  it('creates a tenant with multiple organizations', async () => {
    if (!databaseAvailable) return;

    const tenantId = await createTestTenant('multi-org');
    await createTestOrganization(tenantId, 'HQ');
    await createTestOrganization(tenantId, 'BR1');

    const result = await pool.query('SELECT id FROM organizations WHERE tenant_id = $1', [tenantId]);
    expect(result.rows).toHaveLength(2);
  });

  it('maps multiple users to one tenant', async () => {
    if (!databaseAvailable) return;

    const tenantId = await createTestTenant('multi-user');
    const userA = await createTestUser('multi-user-a');
    const userB = await createTestUser('multi-user-b');

    await pool.query('INSERT INTO user_tenant_memberships (user_id, tenant_id) VALUES ($1, $2), ($3, $2)', [
      userA,
      tenantId,
      userB,
    ]);

    const result = await pool.query('SELECT user_id FROM user_tenant_memberships WHERE tenant_id = $1', [tenantId]);
    expect(result.rows).toHaveLength(2);
  });

  it('maps one user to multiple tenants', async () => {
    if (!databaseAvailable) return;

    const userId = await createTestUser('multi-tenant');
    const tenantA = await createTestTenant('for-user-a');
    const tenantB = await createTestTenant('for-user-b');

    await pool.query('INSERT INTO user_tenant_memberships (user_id, tenant_id) VALUES ($1, $2), ($1, $3)', [
      userId,
      tenantA,
      tenantB,
    ]);

    const result = await pool.query('SELECT tenant_id FROM user_tenant_memberships WHERE user_id = $1', [userId]);
    expect(result.rows).toHaveLength(2);
  });

  it('maps multiple users to one organization, deriving tenant_id via the trigger', async () => {
    if (!databaseAvailable) return;

    const tenantId = await createTestTenant('multi-org-user');
    const organizationId = await createTestOrganization(tenantId, 'SHARED');
    const userA = await createTestUser('org-user-a');
    const userB = await createTestUser('org-user-b');

    await pool.query('INSERT INTO user_tenant_memberships (user_id, tenant_id) VALUES ($1, $3), ($2, $3)', [
      userA,
      userB,
      tenantId,
    ]);
    await pool.query(
      'INSERT INTO user_organization_memberships (user_id, organization_id, role_id) VALUES ($1, $3, $4), ($2, $3, $4)',
      [userA, userB, organizationId, memberRoleId],
    );

    const result = await pool.query<{ user_id: string; tenant_id: string }>(
      'SELECT user_id, tenant_id FROM user_organization_memberships WHERE organization_id = $1',
      [organizationId],
    );
    expect(result.rows).toHaveLength(2);
    expect(result.rows.every((row) => row.tenant_id === tenantId)).toBe(true);
  });

  it('prevents a duplicate user-tenant membership', async () => {
    if (!databaseAvailable) return;

    const userId = await createTestUser('dup-tenant');
    const tenantId = await createTestTenant('dup-tenant');

    await pool.query('INSERT INTO user_tenant_memberships (user_id, tenant_id) VALUES ($1, $2)', [userId, tenantId]);

    await expect(
      pool.query('INSERT INTO user_tenant_memberships (user_id, tenant_id) VALUES ($1, $2)', [userId, tenantId]),
    ).rejects.toThrow(/unique/i);
  });

  it('prevents a duplicate user-organization membership', async () => {
    if (!databaseAvailable) return;

    const tenantId = await createTestTenant('dup-org');
    const organizationId = await createTestOrganization(tenantId, 'DUP');
    const userId = await createTestUser('dup-org');

    await pool.query('INSERT INTO user_tenant_memberships (user_id, tenant_id) VALUES ($1, $2)', [userId, tenantId]);
    await pool.query(
      'INSERT INTO user_organization_memberships (user_id, organization_id, role_id) VALUES ($1, $2, $3)',
      [userId, organizationId, memberRoleId],
    );

    await expect(
      pool.query(
        'INSERT INTO user_organization_memberships (user_id, organization_id, role_id) VALUES ($1, $2, $3)',
        [userId, organizationId, memberRoleId],
      ),
    ).rejects.toThrow(/unique/i);
  });

  it('prevents an organization from referencing a nonexistent tenant', async () => {
    if (!databaseAvailable) return;

    await expect(
      pool.query(
        `INSERT INTO organizations (
           tenant_id, organization_code, organization_name, organization_type_id, industry_type_id,
           country_code, base_currency_code, timezone, date_format, number_format, language_code
         )
         VALUES ($1, 'GHOST', 'Ghost Org', $2, $3, 'IN', 'INR', 'Asia/Kolkata', 'DD-MM-YYYY', 'EN_IN', 'en')`,
        ['999999999', organizationTypeId, industryTypeId],
      ),
    ).rejects.toThrow(/foreign key/i);
  });

  it('prevents an organization membership without a matching tenant membership', async () => {
    if (!databaseAvailable) return;

    const tenantId = await createTestTenant('no-membership');
    const organizationId = await createTestOrganization(tenantId, 'NOMEMB');
    const userId = await createTestUser('no-tenant-membership');

    // Deliberately skip creating the user_tenant_memberships row.
    await expect(
      pool.query(
        'INSERT INTO user_organization_memberships (user_id, organization_id, role_id) VALUES ($1, $2, $3)',
        [userId, organizationId, memberRoleId],
      ),
    ).rejects.toThrow(/foreign key/i);
  });

  it('keeps user account data independent of tenant/organization data', async () => {
    if (!databaseAvailable) return;

    const columns = await pool.query<{ column_name: string }>(
      `SELECT column_name FROM information_schema.columns WHERE table_name = 'users'`,
    );
    const columnNames = columns.rows.map((row) => row.column_name);

    expect(columnNames).not.toContain('tenant_id');
    expect(columnNames).not.toContain('organization_id');
  });
});
