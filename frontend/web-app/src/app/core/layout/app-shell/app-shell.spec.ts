import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideHttpClient } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { signal } from '@angular/core';
import { describe, expect, it, vi } from 'vitest';
import { AuthService } from '../../authentication/auth.service';
import { OrganizationService } from '../../services/organization.service';
import type { OrganizationSummary } from '../../../shared/models/organization.model';
import { AppShellComponent } from './app-shell';

function makeOrganizationSummary(overrides: Partial<OrganizationSummary> = {}): OrganizationSummary {
  return {
    id: 'org-1',
    organizationCode: 'RSC-001',
    organizationName: 'Rock Solid Crushers Pvt Ltd',
    displayName: null,
    organizationTypeName: 'Private Limited',
    industryTypeName: 'Crusher',
    countryName: 'India',
    businessEmail: 'contact@example.com',
    mobileNumber: '+919876500022',
    organizationStatus: 'active',
    createdAt: '2026-01-01T00:00:00.000Z',
    hasLogo: false,
    ...overrides,
  };
}

describe('AppShellComponent', () => {
  async function setup(authServiceOverrides: Partial<AuthService> = {}) {
    await TestBed.configureTestingModule({
      imports: [AppShellComponent],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        {
          provide: AuthService,
          useValue: {
            currentUser: signal({ fullName: 'Jane Doe', username: 'jane.doe' }),
            logout: vi.fn().mockResolvedValue(undefined),
            ...authServiceOverrides,
          },
        },
      ],
    }).compileComponents();

    const fixture = TestBed.createComponent(AppShellComponent);
    fixture.detectChanges();
    return fixture;
  }

  it('logs out and returns to the login page', async () => {
    const logout = vi.fn().mockResolvedValue(undefined);
    const fixture = await setup({ logout });
    const router = TestBed.inject(Router);
    const navigateSpy = vi.spyOn(router, 'navigateByUrl').mockResolvedValue(true);

    await fixture.componentInstance['logout']();

    expect(logout).toHaveBeenCalled();
    expect(navigateSpy).toHaveBeenCalledWith('/login');
  });

  it('toggles and persists the sidebar collapsed state', async () => {
    const fixture = await setup();
    expect(fixture.componentInstance['sidebarCollapsed']()).toBe(false);

    fixture.componentInstance['onSidebarCollapsedChange'](true);

    expect(fixture.componentInstance['sidebarCollapsed']()).toBe(true);
    expect(localStorage.getItem('app-shell.sidebar-collapsed')).toBe('true');

    localStorage.removeItem('app-shell.sidebar-collapsed');
  });

  it('opens the user menu on trigger click and closes it on an outside click', async () => {
    const fixture = await setup();
    const trigger = fixture.nativeElement.querySelector('.app-shell__user-trigger') as HTMLButtonElement;

    expect(fixture.nativeElement.querySelector('.app-shell__user-dropdown')).toBeNull();

    trigger.click();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.app-shell__user-dropdown')).not.toBeNull();

    document.body.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.app-shell__user-dropdown')).toBeNull();
  });

  it('opens the search dropdown on focus and filters results as the user types', async () => {
    const fixture = await setup();
    const input = fixture.nativeElement.querySelector('.app-shell__search-input') as HTMLInputElement;

    input.dispatchEvent(new FocusEvent('focus'));
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.app-shell__search-dropdown')).not.toBeNull();
    expect(fixture.componentInstance['searchResults']().length).toBeGreaterThan(1);

    fixture.componentInstance['onSearchTermChange']('setup');
    fixture.detectChanges();
    const results = fixture.componentInstance['searchResults']();
    expect(results.length).toBeGreaterThan(0);
    expect(results.every((link: { label: string }) => link.label.toLowerCase().includes('setup'))).toBe(true);
  });

  it('navigates to the selected search result and closes the dropdown', async () => {
    const fixture = await setup();
    const router = TestBed.inject(Router);
    const navigateSpy = vi.spyOn(router, 'navigateByUrl').mockResolvedValue(true);

    fixture.componentInstance['openSearch']();
    const [firstLink] = fixture.componentInstance['searchResults']();

    await fixture.componentInstance['goToSearchResult'](firstLink);

    expect(navigateSpy).toHaveBeenCalledWith(firstLink.route);
    expect(fixture.componentInstance['searchOpen']()).toBe(false);
  });

  it('closes the search dropdown on an outside click and on Escape', async () => {
    const fixture = await setup();

    fixture.componentInstance['openSearch']();
    expect(fixture.componentInstance['searchOpen']()).toBe(true);

    document.body.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    expect(fixture.componentInstance['searchOpen']()).toBe(false);

    fixture.componentInstance['openSearch']();
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    expect(fixture.componentInstance['searchOpen']()).toBe(false);
  });

  it('focuses the search input on the Alt+S shortcut', async () => {
    const fixture = await setup();
    const input = fixture.nativeElement.querySelector('.app-shell__search-input') as HTMLInputElement;
    const focusSpy = vi.spyOn(input, 'focus');

    document.dispatchEvent(new KeyboardEvent('keydown', { key: 's', altKey: true }));

    expect(focusSpy).toHaveBeenCalled();
    expect(fixture.componentInstance['searchOpen']()).toBe(true);
  });

  it('logs out when the dropdown "Log out" action is clicked', async () => {
    const logout = vi.fn().mockResolvedValue(undefined);
    const fixture = await setup({ logout });
    const router = TestBed.inject(Router);
    vi.spyOn(router, 'navigateByUrl').mockResolvedValue(true);

    const trigger = fixture.nativeElement.querySelector('.app-shell__user-trigger') as HTMLButtonElement;
    trigger.click();
    fixture.detectChanges();

    const logoutAction = fixture.nativeElement.querySelector('.app-shell__user-dropdown-item') as HTMLButtonElement;
    logoutAction.click();
    fixture.detectChanges();

    expect(logout).toHaveBeenCalled();
  });

  it('shows the organization name in the header once the current organization loads', async () => {
    const fixture = await setup();
    const httpController = TestBed.inject(HttpTestingController);

    const req = httpController.expectOne((request) => request.url.includes('/organizations/current'));
    req.flush({
      success: true,
      message: 'ok',
      data: { organization: makeOrganizationSummary({ organizationName: 'Rock Solid Crushers' }) },
      meta: null,
    });
    fixture.detectChanges();

    expect(fixture.componentInstance['organizationName']()).toBe('Rock Solid Crushers');
  });

  it('picks up an organization created elsewhere in the same session via the shared stream', async () => {
    const fixture = await setup();
    const httpController = TestBed.inject(HttpTestingController);
    httpController.expectOne((request) => request.url.includes('/organizations/current')).flush({
      success: true,
      message: 'ok',
      data: { organization: null },
      meta: null,
    });

    const organizationService = TestBed.inject(OrganizationService);
    organizationService['currentOrganizationSubject'].next(makeOrganizationSummary({ displayName: 'New Co' }));
    fixture.detectChanges();

    expect(fixture.componentInstance['organizationName']()).toBe('New Co');
  });
});
