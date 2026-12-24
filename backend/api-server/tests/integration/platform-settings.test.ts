import request from 'supertest';
import { createApp } from '../../src/app';
import { checkDatabaseHealth, closePool } from '../../src/core/database/pool/pool';

const app = createApp();

let databaseAvailable = false;

beforeAll(async () => {
  databaseAvailable = await checkDatabaseHealth();
});

afterAll(async () => {
  await closePool();
});

describe('GET /api/v1/platform/countries (requires a reachable PostgreSQL database)', () => {
  it('returns the country master list, sorted by name', async () => {
    if (!databaseAvailable) {
      console.warn('Skipping: no reachable PostgreSQL database for integration tests');
      return;
    }

    const response = await request(app).get('/api/v1/platform/countries');

    expect(response.status).toBe(200);
    expect(Array.isArray(response.body.data.countries)).toBe(true);
    expect(response.body.data.countries.length).toBeGreaterThan(100);

    const india = response.body.data.countries.find((country: { iso2: string }) => country.iso2 === 'IN');
    expect(india).toMatchObject({ iso2: 'IN', name: 'India', dialCode: '+91' });

    const names = response.body.data.countries.map((country: { name: string }) => country.name);
    expect(names).toEqual([...names].sort());
  });
});

describe('GET /api/v1/platform/app-config (requires a reachable PostgreSQL database)', () => {
  it('returns branding, attribution and theme configuration from application_settings', async () => {
    if (!databaseAvailable) return;

    const response = await request(app).get('/api/v1/platform/app-config');

    expect(response.status).toBe(200);
    expect(response.body.data.branding).toMatchObject({
      applicationName: 'RockToFort ERP',
      shortName: 'RockToFort',
      description: 'Streamline operations, inventory, dispatch, fleet, accounts and compliances - all in one platform.',
      tagline: 'Integrated ERP for Crusher & Quarry Business',
      wordmark: [
        { text: 'Rock', role: 'primary' },
        { text: 'To', role: 'secondary' },
        { text: 'Fort', role: 'accent' },
        { text: ' ERP', role: 'primary' },
      ],
      wordmarkColors: {
        primary: '#0752A0',
        secondary: '#119CB3',
        accent: '#F45116',
      },
      featureHighlights: expect.arrayContaining([{ code: 'PRODUCTION_MANAGEMENT', label: 'Production Management' }]),
    });
    expect(response.body.data.branding.featureHighlights).toHaveLength(8);
    expect(response.body.data.attribution).toMatchObject({
      developerName: 'ScopeToSolution Technologies Pvt. Ltd.',
      copyrightOwner: 'ScopeToSolution Technologies Pvt. Ltd.',
      showDeveloperAttribution: true,
    });
    expect(response.body.data.attribution.copyrightYear).toBe(new Date().getFullYear());
    expect(response.body.data.theme).toMatchObject({
      primary: '#01387E',
      navigation: '#0B1F3A',
      accent: '#FD530F',
      sidebarBackground: '#01387E',
      sidebarHoverBackground: '#F45116',
      sidebarHoverText: '#FFFFFF',
    });
  });
});
