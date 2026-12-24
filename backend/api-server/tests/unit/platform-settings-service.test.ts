import { PlatformSettingsService } from '../../src/modules/platform/services/platform-settings.service';
import { DEFAULT_APP_CONFIG } from '../../src/modules/platform/models/app-config.model';
import type { ApplicationSettingRepository, ApplicationSettingRow } from '../../src/modules/platform/repositories/interfaces/application-setting.repository';
import type { CommonMasterRepository } from '../../src/modules/platform/repositories/interfaces/common-master.repository';
import type { CountryRepository } from '../../src/modules/platform/repositories/interfaces/country.repository';

function fakeRepository(rows: ApplicationSettingRow[]): ApplicationSettingRepository {
  return { findAllActive: async () => rows };
}

const unusedCountryRepository = {} as CountryRepository;
const unusedCommonMasterRepository = {} as CommonMasterRepository;

describe('PlatformSettingsService.getAppConfiguration', () => {
  it('falls back to safe defaults when application_settings has no rows at all', async () => {
    const service = new PlatformSettingsService(unusedCountryRepository, fakeRepository([]), unusedCommonMasterRepository);

    const config = await service.getAppConfiguration();

    expect(config.branding).toEqual(DEFAULT_APP_CONFIG.branding);
    expect(config.theme).toEqual(DEFAULT_APP_CONFIG.theme);
    expect(config.attribution.developerName).toBe(DEFAULT_APP_CONFIG.attribution.developerName);
    expect(config.attribution.copyrightYear).toBe(new Date().getFullYear());
  });

  it('prefers configured values over defaults when present', async () => {
    const service = new PlatformSettingsService(
      unusedCountryRepository,
      fakeRepository([
        { settingKey: 'APP_NAME', settingValue: 'Custom ERP', dataType: 'STRING' },
        { settingKey: 'THEME_PRIMARY', settingValue: '#123456', dataType: 'STRING' },
        { settingKey: 'THEME_SIDEBAR_BACKGROUND', settingValue: '#654321', dataType: 'STRING' },
        { settingKey: 'SHOW_DEVELOPER_ATTRIBUTION', settingValue: 'false', dataType: 'BOOLEAN' },
      ]),
      unusedCommonMasterRepository,
    );

    const config = await service.getAppConfiguration();

    expect(config.branding.applicationName).toBe('Custom ERP');
    expect(config.theme.primary).toBe('#123456');
    expect(config.theme.sidebarBackground).toBe('#654321');
    expect(config.attribution.showDeveloperAttribution).toBe(false);
    // Unconfigured keys still fall back individually, rather than the whole section going blank.
    expect(config.branding.shortName).toBe(DEFAULT_APP_CONFIG.branding.shortName);
  });

  it('uses a literal COPYRIGHT_YEAR_MODE value instead of the current year when configured', async () => {
    const service = new PlatformSettingsService(
      unusedCountryRepository,
      fakeRepository([{ settingKey: 'COPYRIGHT_YEAR_MODE', settingValue: '2030', dataType: 'STRING' }]),
      unusedCommonMasterRepository,
    );

    const config = await service.getAppConfiguration();

    expect(config.attribution.copyrightYear).toBe(2030);
  });

  it('parses a configured APP_NAME_WORDMARK into its text/role segments', async () => {
    const service = new PlatformSettingsService(
      unusedCountryRepository,
      fakeRepository([
        {
          settingKey: 'APP_NAME_WORDMARK',
          settingValue: JSON.stringify([
            { text: 'Foo', role: 'primary' },
            { text: 'Bar', role: 'accent' },
          ]),
          dataType: 'JSON',
        },
      ]),
      unusedCommonMasterRepository,
    );

    const config = await service.getAppConfiguration();

    expect(config.branding.wordmark).toEqual([
      { text: 'Foo', role: 'primary' },
      { text: 'Bar', role: 'accent' },
    ]);
  });

  it('falls back to the default wordmark when APP_NAME_WORDMARK is malformed JSON', async () => {
    const service = new PlatformSettingsService(
      unusedCountryRepository,
      fakeRepository([{ settingKey: 'APP_NAME_WORDMARK', settingValue: 'not valid json', dataType: 'JSON' }]),
      unusedCommonMasterRepository,
    );

    const config = await service.getAppConfiguration();

    expect(config.branding.wordmark).toEqual(DEFAULT_APP_CONFIG.branding.wordmark);
  });

  it('falls back to the default wordmark when APP_NAME_WORDMARK entries have an invalid role', async () => {
    const service = new PlatformSettingsService(
      unusedCountryRepository,
      fakeRepository([
        {
          settingKey: 'APP_NAME_WORDMARK',
          settingValue: JSON.stringify([{ text: 'Foo', role: 'not-a-real-role' }]),
          dataType: 'JSON',
        },
      ]),
      unusedCommonMasterRepository,
    );

    const config = await service.getAppConfiguration();

    expect(config.branding.wordmark).toEqual(DEFAULT_APP_CONFIG.branding.wordmark);
  });
});
