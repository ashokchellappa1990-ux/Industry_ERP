export interface WordmarkSegment {
  text: string;
  role: 'primary' | 'secondary' | 'accent';
}

export interface AppWordmarkColors {
  primary: string;
  secondary: string;
  accent: string;
}

// A feature highlight chip shown on the login page's brand panel (e.g. "Production
// Management"). `code` identifies which icon to render - the frontend owns a small, fixed icon
// set keyed by code, since SVG path data has no sane place to live in application_settings.
export interface AppFeatureHighlight {
  code: string;
  label: string;
}

export interface AppBranding {
  applicationName: string;
  shortName: string;
  description: string;
  tagline: string;
  wordmark: WordmarkSegment[];
  wordmarkColors: AppWordmarkColors;
  featureHighlights: AppFeatureHighlight[];
}

export interface AppAttribution {
  developerName: string;
  copyrightOwner: string;
  copyrightYear: number;
  showDeveloperAttribution: boolean;
}

export interface AppTheme {
  primary: string;
  primaryDark: string;
  secondary: string;
  accent: string;
  navigation: string;
  lightTeal: string;
  lightOrange: string;
  pageBackground: string;
  cardBackground: string;
  textPrimary: string;
  textSecondary: string;
  border: string;
  success: string;
  warning: string;
  error: string;
  info: string;
  sidebarBackground: string;
  sidebarHoverBackground: string;
  sidebarHoverText: string;
}

export interface AppConfiguration {
  branding: AppBranding;
  attribution: AppAttribution;
  theme: AppTheme;
}

// Used only if application_settings rows are missing (e.g. a fresh database before migrations
// finish seeding it) - keeps the app from breaking rather than exposing a 500 or blank theme.
// The company logo is deliberately absent from this shape altogether (SHOW_COMPANY_LOGO exists
// only as a documented "always false" setting, never as something this API returns or the
// frontend can use to display a logo).
export const DEFAULT_APP_CONFIG: AppConfiguration = {
  branding: {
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
    featureHighlights: [
      { code: 'PRODUCTION_MANAGEMENT', label: 'Production Management' },
      { code: 'DISPATCH_LOGISTICS', label: 'Dispatch & Logistics' },
      { code: 'INVENTORY_CONTROL', label: 'Inventory Control' },
      { code: 'SALES_BILLING', label: 'Sales & Billing' },
      { code: 'PURCHASE_PROCUREMENT', label: 'Purchase & Procurement' },
      { code: 'FLEET_EQUIPMENT', label: 'Fleet & Equipment' },
      { code: 'FINANCE_ACCOUNTS', label: 'Finance & Accounts' },
      { code: 'REPORTS_ANALYTICS', label: 'Reports & Analytics' },
    ],
  },
  attribution: {
    developerName: 'ScopeToSolution Technologies Pvt. Ltd.',
    copyrightOwner: 'ScopeToSolution Technologies Pvt. Ltd.',
    copyrightYear: new Date().getFullYear(),
    showDeveloperAttribution: true,
  },
  theme: {
    primary: '#01387E',
    primaryDark: '#022F6C',
    secondary: '#119CB3',
    accent: '#FD530F',
    navigation: '#0B1F3A',
    lightTeal: '#DDF3F6',
    lightOrange: '#FFF0E9',
    pageBackground: '#F5F7FA',
    cardBackground: '#FFFFFF',
    textPrimary: '#1F2937',
    textSecondary: '#64748B',
    border: '#E2E8F0',
    success: '#16A34A',
    warning: '#D97706',
    error: '#DC2626',
    info: '#119CB3',
    sidebarBackground: '#01387E',
    sidebarHoverBackground: '#F45116',
    sidebarHoverText: '#FFFFFF',
  },
};
