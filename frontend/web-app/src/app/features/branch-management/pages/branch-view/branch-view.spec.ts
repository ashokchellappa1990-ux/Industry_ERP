import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router, convertToParamMap, provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';
import { BranchService } from '../../../../core/services/branch.service';
import type { BranchViewDetail } from '../../../../shared/models/branch.model';
import { BranchViewPage } from './branch-view';

function makeViewDetail(overrides: Partial<BranchViewDetail> = {}): BranchViewDetail {
  return {
    id: 'branch-1',
    organizationName: 'Rock Solid Crushers Pvt Ltd',
    organizationCode: 'RSC-001',
    branchEntityTypeName: 'Head Office',
    entityNatureName: null,
    parentBranchName: null,
    branchName: 'Chennai Head Office',
    branchCode: 'HO-001',
    displayName: null,
    branchDescription: null,
    effectiveFrom: '2026-01-01',
    effectiveTo: null,
    addresses: [
      {
        addressLine1: 'Plot 1, Industrial Area',
        addressLine2: null,
        countryName: 'India',
        stateName: 'Tamil Nadu',
        district: null,
        city: 'Chennai',
        postalCode: '600001',
        latitude: null,
        longitude: null,
        isPrimary: true,
      },
    ],
    contacts: [
      {
        contactPerson: 'Ashok Kumar',
        designation: null,
        mobileNumber: '+919876500022',
        alternateMobileNumber: null,
        email: null,
        landlineNumber: null,
        isPrimary: true,
      },
    ],
    taxRegistrations: [],
    isPrimaryBranch: true,
    branchStatus: 'active',
    remarks: null,
    bankAccounts: [],
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    ...overrides,
  };
}

describe('BranchViewPage', () => {
  async function setup(getBranchForView: () => unknown = () => of(makeViewDetail()), branchId: string | null = 'branch-1') {
    await TestBed.configureTestingModule({
      imports: [BranchViewPage],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        { provide: ActivatedRoute, useValue: { snapshot: { paramMap: convertToParamMap(branchId ? { branchId } : {}) } } },
        { provide: BranchService, useValue: { getBranchForView: vi.fn(getBranchForView) } },
      ],
    }).compileComponents();

    const fixture = TestBed.createComponent(BranchViewPage);
    fixture.detectChanges();
    return { fixture };
  }

  it('fetches and displays the fully-resolved branch detail on init', async () => {
    const { fixture } = await setup();
    const page = fixture.componentInstance;

    expect(page['loading']()).toBe(false);
    expect(page['detail']()?.branchCode).toBe('HO-001');
  });

  it('shows a load error message when the request fails', async () => {
    const { fixture } = await setup(() => throwError(() => ({ status: 0, error: undefined })));
    const page = fixture.componentInstance;

    expect(page['loading']()).toBe(false);
    expect(page['loadError']()).toBeTruthy();
    expect(page['detail']()).toBeNull();
  });

  it('shows a load error without calling the service when no branchId route param is present', async () => {
    const getBranchForView = vi.fn(() => of(makeViewDetail()));
    const { fixture } = await setup(getBranchForView, null);
    const page = fixture.componentInstance;

    expect(page['loading']()).toBe(false);
    expect(page['loadError']()).toBeTruthy();
    expect(getBranchForView).not.toHaveBeenCalled();
  });

  it('shows tax registration and bank account details when present', async () => {
    const { fixture } = await setup(() =>
      of(
        makeViewDetail({
          taxRegistrations: [{ taxTypeName: 'GST', registrationNumber: 'GSTIN123', effectiveDate: null, expiryDate: null }],
          bankAccounts: [
            {
              id: 'bank-1',
              bankName: 'State Bank',
              bankBranchName: 'Chennai Main',
              accountHolderName: 'Chennai Head Office',
              maskedAccountNumber: '******7890',
              accountTypeName: 'Savings',
              ifscCode: 'SBIN0000123',
              swiftCode: null,
              micrCode: null,
              countryName: 'India',
              currencyCode: 'INR',
              accountPurposeName: 'General Operations',
              isPrimaryAccount: true,
              accountStatus: 'active',
            },
          ],
        }),
      ),
    );

    const html = (fixture.nativeElement as HTMLElement).textContent ?? '';
    expect(html).toContain('GSTIN123');
    expect(html).toContain('State Bank');
    expect(html).toContain('******7890');
  });

  it('navigates back to the branch list page', async () => {
    const { fixture } = await setup();
    const router = TestBed.inject(Router);
    const navigateSpy = vi.spyOn(router, 'navigate').mockResolvedValue(true);

    await fixture.componentInstance['goToList']();

    expect(navigateSpy).toHaveBeenCalledWith(['/dashboard/branches']);
  });

  it('navigates to the edit page for this branch', async () => {
    const { fixture } = await setup();
    const router = TestBed.inject(Router);
    const navigateSpy = vi.spyOn(router, 'navigate').mockResolvedValue(true);

    await fixture.componentInstance['goToEdit']();

    expect(navigateSpy).toHaveBeenCalledWith(['/dashboard/branches', 'branch-1', 'edit']);
  });
});
