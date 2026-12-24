import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router, convertToParamMap, provideRouter } from '@angular/router';
import { signal } from '@angular/core';
import { of } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';
import { AuthService } from '../../../../core/authentication/auth.service';
import { OrganizationService } from '../../../../core/services/organization.service';
import type { OrganizationSummary } from '../../../../shared/models/organization.model';
import { DashboardPage } from './dashboard';

describe('DashboardPage', () => {
  async function setup(
    authServiceOverrides: Partial<AuthService> = {},
    organization: OrganizationSummary | null = null,
    queryParams: Record<string, string> = {},
  ) {
    await TestBed.configureTestingModule({
      imports: [DashboardPage],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        {
          provide: AuthService,
          useValue: {
            currentUser: signal({ fullName: 'Jane Doe', username: 'jane.doe' }),
            ...authServiceOverrides,
          },
        },
        {
          provide: OrganizationService,
          useValue: { getCurrentOrganization: () => of(organization) },
        },
        {
          provide: ActivatedRoute,
          useValue: { snapshot: { queryParamMap: convertToParamMap(queryParams) } },
        },
      ],
    }).compileComponents();

    const fixture = TestBed.createComponent(DashboardPage);
    fixture.detectChanges();
    return fixture;
  }

  it('shows a welcome message for the signed-in user', async () => {
    const fixture = await setup();
    const text = (fixture.nativeElement as HTMLElement).textContent ?? '';

    expect(text).toContain('Welcome, Jane Doe');
    expect(text).toContain('jane.doe');
  });

  it('shows the organization setup call-to-action when no organization exists yet', async () => {
    const fixture = await setup();
    const text = (fixture.nativeElement as HTMLElement).textContent ?? '';

    expect(text).toContain('Set up your organization');
  });

  it('navigates to the organization setup page', async () => {
    const fixture = await setup();
    const router = TestBed.inject(Router);
    const navigateSpy = vi.spyOn(router, 'navigateByUrl').mockResolvedValue(true);

    await fixture.componentInstance['goToOrganizationSetup']();

    expect(navigateSpy).toHaveBeenCalledWith('/dashboard/organization-setup');
  });

  it('shows the organization details and a success banner once one has been created', async () => {
    const organization: OrganizationSummary = {
      id: 'org-1',
      organizationCode: 'RSC-001',
      organizationName: 'Rock Solid Crushers Pvt Ltd',
      displayName: null,
      organizationTypeName: 'Private Limited',
      industryTypeName: 'Crusher',
      countryName: 'India',
      businessEmail: 'contact@rocksolidcrushers.example',
      mobileNumber: '+919876500022',
      organizationStatus: 'active',
      createdAt: new Date().toISOString(),
      hasLogo: false,
    };

    const fixture = await setup({}, organization, { organizationCreated: 'true' });
    const text = (fixture.nativeElement as HTMLElement).textContent ?? '';

    expect(text).toContain('Rock Solid Crushers Pvt Ltd');
    expect(text).toContain('RSC-001');
    expect(text).toContain('created successfully');
    expect(text).not.toContain('Set up your organization');
  });
});
