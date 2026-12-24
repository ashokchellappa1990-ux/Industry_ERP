import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router, convertToParamMap, provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';
import { SupplierService } from '../../../../core/services/supplier.service';
import type { SupplierViewDetail } from '../../../../shared/models/supplier.model';
import { SupplierViewPage } from './supplier-view';

function makeViewDetail(overrides: Partial<SupplierViewDetail> = {}): SupplierViewDetail {
  return {
    id: 'supplier-1',
    organizationName: 'Rock Solid Crushers Pvt Ltd',
    organizationCode: 'RSC-001',
    branchName: null,
    supplierTypeName: 'Raw Material',
    entityNatureName: null,
    supplierName: 'Acme Minerals',
    supplierCode: 'ACME-001',
    displayName: null,
    businessDescription: null,
    website: null,
    addresses: [
      {
        addressLine1: 'Plot 1, Industrial Area',
        addressLine2: null,
        countryName: 'India',
        stateName: 'Tamil Nadu',
        district: null,
        city: 'Chennai',
        postalCode: '600001',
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
    paymentTermsName: null,
    creditPeriodDays: null,
    currencyCode: null,
    supplierStatus: 'active',
    remarks: null,
    bankAccounts: [],
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    ...overrides,
  };
}

describe('SupplierViewPage', () => {
  async function setup(getSupplierForView: () => unknown = () => of(makeViewDetail()), supplierId: string | null = 'supplier-1') {
    await TestBed.configureTestingModule({
      imports: [SupplierViewPage],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        { provide: ActivatedRoute, useValue: { snapshot: { paramMap: convertToParamMap(supplierId ? { supplierId } : {}) } } },
        { provide: SupplierService, useValue: { getSupplierForView: vi.fn(getSupplierForView) } },
      ],
    }).compileComponents();

    const fixture = TestBed.createComponent(SupplierViewPage);
    fixture.detectChanges();
    return { fixture };
  }

  it('fetches and displays the fully-resolved supplier detail on init', async () => {
    const { fixture } = await setup();
    const page = fixture.componentInstance;

    expect(page['loading']()).toBe(false);
    expect(page['detail']()?.supplierCode).toBe('ACME-001');
  });

  it('shows a load error message when the request fails', async () => {
    const { fixture } = await setup(() => throwError(() => ({ status: 0, error: undefined })));
    const page = fixture.componentInstance;

    expect(page['loading']()).toBe(false);
    expect(page['loadError']()).toBeTruthy();
    expect(page['detail']()).toBeNull();
  });

  it('shows a load error without calling the service when no supplierId route param is present', async () => {
    const getSupplierForView = vi.fn(() => of(makeViewDetail()));
    const { fixture } = await setup(getSupplierForView, null);
    const page = fixture.componentInstance;

    expect(page['loading']()).toBe(false);
    expect(page['loadError']()).toBeTruthy();
    expect(getSupplierForView).not.toHaveBeenCalled();
  });

  it('shows "Whole Organization" when the supplier has no specific branch', async () => {
    const { fixture } = await setup(() => of(makeViewDetail({ branchName: null })));

    const html = (fixture.nativeElement as HTMLElement).textContent ?? '';
    expect(html).toContain('Whole Organization');
  });

  it('shows tax registration, bank account and commercial terms details when present', async () => {
    const { fixture } = await setup(() =>
      of(
        makeViewDetail({
          branchName: 'Chengalpattu Crusher Plant',
          taxRegistrations: [{ taxTypeName: 'GST', registrationNumber: 'GSTIN123', effectiveDate: null, expiryDate: null }],
          paymentTermsName: 'Net 30',
          creditPeriodDays: 30,
          currencyCode: 'INR',
          bankAccounts: [
            {
              id: 'bank-1',
              bankName: 'State Bank',
              bankBranchName: 'Chennai Main',
              accountHolderName: 'Acme Minerals',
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
    expect(html).toContain('Chengalpattu Crusher Plant');
    expect(html).toContain('GSTIN123');
    expect(html).toContain('State Bank');
    expect(html).toContain('******7890');
    expect(html).toContain('Net 30');
  });

  it('navigates back to the supplier list page', async () => {
    const { fixture } = await setup();
    const router = TestBed.inject(Router);
    const navigateSpy = vi.spyOn(router, 'navigate').mockResolvedValue(true);

    await fixture.componentInstance['goToList']();

    expect(navigateSpy).toHaveBeenCalledWith(['/dashboard/suppliers']);
  });

  it('navigates to the edit page for this supplier', async () => {
    const { fixture } = await setup();
    const router = TestBed.inject(Router);
    const navigateSpy = vi.spyOn(router, 'navigate').mockResolvedValue(true);

    await fixture.componentInstance['goToEdit']();

    expect(navigateSpy).toHaveBeenCalledWith(['/dashboard/suppliers', 'supplier-1', 'edit']);
  });
});
