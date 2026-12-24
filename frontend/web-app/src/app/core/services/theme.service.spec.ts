import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import { DEFAULT_APP_CONFIG } from '../../shared/models/app-config.model';
import { ThemeService } from './theme.service';

describe('ThemeService', () => {
  function setup() {
    TestBed.configureTestingModule({});
    return TestBed.inject(ThemeService);
  }

  it('applies every valid theme colour as a CSS custom property on the document root', () => {
    const service = setup();

    service.apply(DEFAULT_APP_CONFIG.theme);

    const root = document.documentElement;
    expect(root.style.getPropertyValue('--app-color-primary').trim()).toBe('#01387E');
    expect(root.style.getPropertyValue('--app-color-navigation').trim()).toBe('#0B1F3A');
    expect(root.style.getPropertyValue('--app-color-danger').trim()).toBe('#DC2626');
    expect(root.style.getPropertyValue('--app-color-sidebar-bg').trim()).toBe('#01387E');
  });

  it('ignores an invalid colour value rather than applying it', () => {
    const service = setup();
    document.documentElement.style.removeProperty('--app-color-accent');

    service.apply({ ...DEFAULT_APP_CONFIG.theme, accent: 'not-a-colour' });

    expect(document.documentElement.style.getPropertyValue('--app-color-accent').trim()).toBe('');
  });
});
