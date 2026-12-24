import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';
import { OrganizationService } from '../../../../core/services/organization.service';
import type { OrganizationViewDetail } from '../../../../shared/models/organization.model';
import { OrganizationViewPage } from './organization-view';

function makeViewDetail(overrides: Partial<OrganizationViewDetail> = {}): OrganizationViewDetail {
  return {
    id: 'org-1',
    organizationCode: 'RSC-001',
    organizationName: 'Rock Solid Crushers Pvt Ltd',
    displayName: null,
    businessDescription: null,
    website: null,
    organizationTypeName: 'Private Limited',
    industryTypeName: 'Crusher',
    entityNatureName: null,
    countryName: 'India',
    baseCurrencyName: 'Indian Rupee',
    timezoneName: 'India Standard Time',
    dateFormatName: 'DD-MM-YYYY',
    numberFormatName: 'Indian Numbering',
    languageName: 'English',
    primaryContactPerson: 'Ashok Kumar',
    businessEmail: 'contact@example.com',
    mobileNumber: '+919876500022',
    alternateContactNumber: null,
    organizationStatus: 'active',
    createdAt: '2026-01-01T00:00:00.000Z',
    hasLogo: false,
    taxRegistrations: [],
    addresses: [],
    additionalContacts: [],
    ...overrides,
  };
}

describe('OrganizationViewPage', () => {
  async function setup(getOrganizationForView: () => unknown = () => of(makeViewDetail())) {
    await TestBed.configureTestingModule({
      imports: [OrganizationViewPage],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        { provide: OrganizationService, useValue: { getOrganizationForView: vi.fn(getOrganizationForView) } },
      ],
    }).compileComponents();

    const fixture = TestBed.createComponent(OrganizationViewPage);
    fixture.detectChanges();
    return { fixture };
  }

  it('fetches and displays the fully-resolved organization detail on init', async () => {
    const { fixture } = await setup();
    const page = fixture.componentInstance;

    expect(page['loading']()).toBe(false);
    expect(page['detail']()?.organizationCode).toBe('RSC-001');
  });

  it('shows a load error message when the request fails', async () => {
    const { fixture } = await setup(() => throwError(() => ({ status: 0, error: undefined })));
    const page = fixture.componentInstance;

    expect(page['loading']()).toBe(false);
    expect(page['loadError']()).toBeTruthy();
    expect(page['detail']()).toBeNull();
  });

  it('shows tax registrations, additional contacts and addresses when present', async () => {
    const { fixture } = await setup(() =>
      of(
        makeViewDetail({
          taxRegistrations: [
            {
              taxTypeName: 'GST',
              registrationNumber: 'GSTIN123',
              registrationStatusName: 'Active',
              effectiveDate: '2026-01-01',
              expiryDate: null,
            },
          ],
          additionalContacts: [{ contactPerson: 'Priya Singh', email: 'priya@example.com', mobileNumber: '+919876500033' }],
          addresses: [
            {
              addressTypeName: 'Registered Office',
              addressLine1: '12 Industrial Estate',
              addressLine2: null,
              countryName: 'India',
              stateName: 'Tamil Nadu',
              city: 'Chennai',
              postalCode: '600001',
              landmark: null,
              isPrimary: true,
            },
          ],
        }),
      ),
    );

    const html = (fixture.nativeElement as HTMLElement).textContent ?? '';
    expect(html).toContain('GSTIN123');
    expect(html).toContain('Priya Singh');
    expect(html).toContain('12 Industrial Estate');
  });

  it('navigates back to the organization list page', async () => {
    const { fixture } = await setup();
    const router = TestBed.inject(Router);
    const navigateSpy = vi.spyOn(router, 'navigate').mockResolvedValue(true);

    await fixture.componentInstance['goToList']();

    expect(navigateSpy).toHaveBeenCalledWith(['/dashboard/organizations']);
  });
});
