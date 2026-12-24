import { ValidationError } from '../../../core/exceptions/app-error';
import type { AppConfiguration, AppFeatureHighlight, WordmarkSegment } from '../models/app-config.model';
import { DEFAULT_APP_CONFIG } from '../models/app-config.model';
import type { CommonMaster } from '../models/common-master.model';
import type { Country } from '../models/country.model';
import type { ApplicationSettingRepository } from '../repositories/interfaces/application-setting.repository';
import type { CommonMasterRepository } from '../repositories/interfaces/common-master.repository';
import type { CountryRepository } from '../repositories/interfaces/country.repository';

function toBoolean(value: string | undefined, fallback: boolean): boolean {
  if (value === undefined) return fallback;
  return value.toLowerCase() === 'true';
}

function isWordmarkRole(role: unknown): role is WordmarkSegment['role'] {
  return role === 'primary' || role === 'secondary' || role === 'accent';
}

function resolveWordmark(settings: Map<string, string>, fallback: WordmarkSegment[]): WordmarkSegment[] {
  const raw = settings.get('APP_NAME_WORDMARK');
  if (!raw) return fallback;

  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return fallback;

    const segments = parsed.filter((segment): segment is WordmarkSegment => {
      if (typeof segment !== 'object' || segment === null) return false;
      const candidate = segment as Record<string, unknown>;
      return typeof candidate.text === 'string' && isWordmarkRole(candidate.role);
    });

    return segments.length > 0 ? segments : fallback;
  } catch {
    return fallback;
  }
}

function resolveFeatureHighlights(settings: Map<string, string>, fallback: AppFeatureHighlight[]): AppFeatureHighlight[] {
  const raw = settings.get('LOGIN_FEATURE_CARDS');
  if (!raw) return fallback;

  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return fallback;

    const highlights = parsed.filter((item): item is AppFeatureHighlight => {
      if (typeof item !== 'object' || item === null) return false;
      const candidate = item as Record<string, unknown>;
      return typeof candidate.code === 'string' && typeof candidate.label === 'string';
    });

    return highlights.length > 0 ? highlights : fallback;
  } catch {
    return fallback;
  }
}

function resolveCopyrightYear(settings: Map<string, string>): number {
  const mode = settings.get('COPYRIGHT_YEAR_MODE');
  if (mode && mode !== 'DYNAMIC') {
    const literalYear = Number.parseInt(mode, 10);
    if (Number.isInteger(literalYear)) {
      return literalYear;
    }
  }
  return new Date().getFullYear();
}

export class PlatformSettingsService {
  constructor(
    private readonly countryRepository: CountryRepository,
    private readonly applicationSettingRepository: ApplicationSettingRepository,
    private readonly commonMasterRepository: CommonMasterRepository,
  ) {}

  async getCountries(): Promise<Country[]> {
    return this.countryRepository.findAllActive();
  }

  async getAppConfiguration(): Promise<AppConfiguration> {
    const rows = await this.applicationSettingRepository.findAllActive();
    const settings = new Map(rows.map((row) => [row.settingKey, row.settingValue]));
    const defaults = DEFAULT_APP_CONFIG;

    return {
      branding: {
        applicationName: settings.get('APP_NAME') ?? defaults.branding.applicationName,
        shortName: settings.get('APP_SHORT_NAME') ?? defaults.branding.shortName,
        description: settings.get('APP_DESCRIPTION') ?? defaults.branding.description,
        tagline: settings.get('APP_TAGLINE') ?? defaults.branding.tagline,
        wordmark: resolveWordmark(settings, defaults.branding.wordmark),
        wordmarkColors: {
          primary: settings.get('WORDMARK_COLOR_PRIMARY') ?? defaults.branding.wordmarkColors.primary,
          secondary: settings.get('WORDMARK_COLOR_SECONDARY') ?? defaults.branding.wordmarkColors.secondary,
          accent: settings.get('WORDMARK_COLOR_ACCENT') ?? defaults.branding.wordmarkColors.accent,
        },
        featureHighlights: resolveFeatureHighlights(settings, defaults.branding.featureHighlights),
      },
      attribution: {
        developerName: settings.get('DEVELOPER_NAME') ?? defaults.attribution.developerName,
        copyrightOwner: settings.get('COPYRIGHT_OWNER') ?? defaults.attribution.copyrightOwner,
        copyrightYear: resolveCopyrightYear(settings),
        showDeveloperAttribution: toBoolean(settings.get('SHOW_DEVELOPER_ATTRIBUTION'), defaults.attribution.showDeveloperAttribution),
      },
      theme: {
        primary: settings.get('THEME_PRIMARY') ?? defaults.theme.primary,
        primaryDark: settings.get('THEME_PRIMARY_DARK') ?? defaults.theme.primaryDark,
        secondary: settings.get('THEME_SECONDARY') ?? defaults.theme.secondary,
        accent: settings.get('THEME_ACCENT') ?? defaults.theme.accent,
        navigation: settings.get('THEME_NAVIGATION') ?? defaults.theme.navigation,
        lightTeal: settings.get('THEME_LIGHT_TEAL') ?? defaults.theme.lightTeal,
        lightOrange: settings.get('THEME_LIGHT_ORANGE') ?? defaults.theme.lightOrange,
        pageBackground: settings.get('THEME_PAGE_BACKGROUND') ?? defaults.theme.pageBackground,
        cardBackground: settings.get('THEME_CARD_BACKGROUND') ?? defaults.theme.cardBackground,
        textPrimary: settings.get('THEME_TEXT_PRIMARY') ?? defaults.theme.textPrimary,
        textSecondary: settings.get('THEME_TEXT_SECONDARY') ?? defaults.theme.textSecondary,
        border: settings.get('THEME_BORDER') ?? defaults.theme.border,
        success: settings.get('THEME_SUCCESS') ?? defaults.theme.success,
        warning: settings.get('THEME_WARNING') ?? defaults.theme.warning,
        error: settings.get('THEME_ERROR') ?? defaults.theme.error,
        info: settings.get('THEME_INFO') ?? defaults.theme.info,
        sidebarBackground: settings.get('THEME_SIDEBAR_BACKGROUND') ?? defaults.theme.sidebarBackground,
        sidebarHoverBackground: settings.get('THEME_SIDEBAR_HOVER_BACKGROUND') ?? defaults.theme.sidebarHoverBackground,
        sidebarHoverText: settings.get('THEME_SIDEBAR_HOVER_TEXT') ?? defaults.theme.sidebarHoverText,
      },
    };
  }

  async getMasters(masterType: string, parentId?: string, countryCode?: string): Promise<CommonMaster[]> {
    return this.commonMasterRepository.findActiveByType(masterType, parentId, countryCode);
  }

  /** Throws NotFoundError/ValidationError if the id does not resolve to an active record of the expected type - never trust a frontend-supplied id blindly. */
  async requireMasterById(id: string, masterType: string, field: string): Promise<CommonMaster> {
    const master = await this.commonMasterRepository.findActiveById(id, masterType);
    if (!master) {
      throw new ValidationError([{ field, message: `Selected ${masterType.toLowerCase().replace(/_/g, ' ')} is invalid or no longer available` }]);
    }
    return master;
  }

  /** Same as requireMasterById but by (masterType, masterCode) - used for codes stored directly on a record, such as currency/timezone/date format. */
  async requireMasterByCode(masterType: string, masterCode: string, field: string): Promise<CommonMaster> {
    const master = await this.commonMasterRepository.findActiveByTypeAndCode(masterType, masterCode);
    if (!master) {
      throw new ValidationError([{ field, message: `Selected ${masterType.toLowerCase().replace(/_/g, ' ')} is invalid or no longer available` }]);
    }
    return master;
  }

  async requireCountry(iso2: string, field: string): Promise<Country> {
    const country = await this.countryRepository.findActiveByIso2(iso2);
    if (!country) {
      throw new ValidationError([{ field, message: 'Selected country is invalid or no longer available' }]);
    }
    return country;
  }
}
