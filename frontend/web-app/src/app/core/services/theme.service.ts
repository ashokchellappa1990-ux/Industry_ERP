import { Injectable } from '@angular/core';
import type { AppTheme } from '../../shared/models/app-config.model';

const HEX_COLOR_PATTERN = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i;

// Maps each AppTheme key to the CSS custom property the rest of the app already reads through
// (buttons, inputs, sidebar, cards, alerts, ...). Applying the theme is just overwriting these
// custom properties on :root - no component needs to know a theme was ever applied.
const THEME_CSS_VARIABLES: Record<keyof AppTheme, string> = {
  primary: '--app-color-primary',
  primaryDark: '--app-color-primary-dark',
  secondary: '--app-color-secondary',
  accent: '--app-color-accent',
  navigation: '--app-color-navigation',
  lightTeal: '--app-color-light-teal',
  lightOrange: '--app-color-light-orange',
  pageBackground: '--app-color-surface-muted',
  cardBackground: '--app-color-surface',
  textPrimary: '--app-color-text',
  textSecondary: '--app-color-text-muted',
  border: '--app-color-border',
  success: '--app-color-success',
  warning: '--app-color-warning',
  error: '--app-color-danger',
  info: '--app-color-info',
  sidebarBackground: '--app-color-sidebar-bg',
  sidebarHoverBackground: '--app-color-sidebar-hover-bg',
  sidebarHoverText: '--app-color-sidebar-hover-text',
};

@Injectable({ providedIn: 'root' })
export class ThemeService {
  // Never trust a colour value from the database (or its fallback) without validating it first -
  // an invalid value would otherwise silently break every themed control on the page.
  apply(theme: AppTheme): void {
    const root = document.documentElement;

    for (const key of Object.keys(THEME_CSS_VARIABLES) as (keyof AppTheme)[]) {
      const value = theme[key];
      if (HEX_COLOR_PATTERN.test(value)) {
        root.style.setProperty(THEME_CSS_VARIABLES[key], value);
      }
    }
  }
}
