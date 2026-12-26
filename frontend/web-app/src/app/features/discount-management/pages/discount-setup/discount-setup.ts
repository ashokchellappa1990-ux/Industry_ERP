import type { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { BranchService } from '../../../../core/services/branch.service';
import { CustomerService } from '../../../../core/services/customer.service';
import { DiscountService } from '../../../../core/services/discount.service';
import { ItemService } from '../../../../core/services/item.service';
import { OrganizationService } from '../../../../core/services/organization.service';
import { PlatformService } from '../../../../core/services/platform.service';
import { AlertComponent } from '../../../../shared/components/alerts/alert/alert';
import { ButtonComponent } from '../../../../shared/components/buttons/button/button';
import type { SelectOption } from '../../../../shared/components/dropdowns/select/select';
import { SelectComponent } from '../../../../shared/components/dropdowns/select/select';
import { TextInputComponent } from '../../../../shared/components/inputs/text-input/text-input';
import { AppLoaderComponent } from '../../../../shared/components/loader/app-loader';
import { ModalComponent } from '../../../../shared/components/modals/modal/modal';
import { PageHeaderComponent } from '../../../../shared/components/page-header/page-header';
import type { CommonMaster } from '../../../../shared/models/common-master.model';
import type { DiscountEditDetail, DiscountScope, DiscountValueType, UpdateDiscountRequest } from '../../../../shared/models/discount.model';
import type { OrganizationListItem } from '../../../../shared/models/organization.model';
import { extractApiError } from '../../../../shared/utilities/api-error.util';
import { fieldError } from '../../../../shared/utilities/form-error.util';

const DISCOUNT_CODE_PATTERN = /^[A-Z0-9_-]+$/;
const DISCOUNT_CODE_CHAR_PATTERN = /[A-Z0-9_-]/;
const DECIMAL_CHAR_PATTERN = /[0-9.]/;

export interface DiscountSetupTab {
  label: string;
}

const TABS: DiscountSetupTab[] = [{ label: 'Organization & Scope' }, { label: 'Discount Details' }];

// Which flattened form controls belong to each tab, so "Next" can validate just that tab.
const TAB_FIELD_NAMES: string[][] = [
  ['organizationId', 'associatedWith', 'branchId', 'discountScope', 'customerId', 'itemId'],
  ['discountCode', 'discountName', 'description', 'discountValueType', 'discountValue', 'currencyCode', 'effectiveFrom', 'effectiveTo', 'remarks'],
];

// A fixed system status (a DB check constraint on discounts.discount_status), not a common_masters
// list - the same two options the discount list page's own status filter already uses.
const STATUS_OPTIONS: SelectOption[] = [
  { value: 'active', label: 'Active' },
  { value: 'inactive', label: 'Inactive' },
];

const ASSOCIATED_WITH_OPTIONS: SelectOption[] = [
  { value: 'organization', label: 'Whole Organization' },
  { value: 'branch', label: 'Specific Branch' },
];

// Fixed, non-extensible modes - a DB check constraint on discounts.discount_scope, not a
// common_masters list, exactly like discountValueTypeOptions below.
const DISCOUNT_SCOPE_OPTIONS: (SelectOption & { hint: string })[] = [
  { value: 'general', label: 'General', hint: 'Applies to all customers, all products.' },
  { value: 'customer', label: 'Customer', hint: 'A specific customer, all products.' },
  { value: 'item', label: 'Item', hint: 'A specific product, all customers.' },
  { value: 'customer_item', label: 'Customer + Item', hint: 'A specific customer and a specific product together.' },
];

const DISCOUNT_VALUE_TYPE_OPTIONS: SelectOption[] = [
  { value: 'percentage', label: 'Percentage' },
  { value: 'flat_amount', label: 'Flat Amount' },
];

function toCodeSelectOptions(masters: CommonMaster[]): SelectOption[] {
  return masters.map((master) => ({ value: master.masterCode, label: master.masterName }));
}

@Component({
  selector: 'app-discount-setup-page',
  imports: [
    ReactiveFormsModule,
    AlertComponent,
    ButtonComponent,
    SelectComponent,
    TextInputComponent,
    PageHeaderComponent,
    ModalComponent,
    AppLoaderComponent,
  ],
  templateUrl: './discount-setup.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DiscountSetupPage {
  private readonly formBuilder = inject(FormBuilder);
  private readonly platformService = inject(PlatformService);
  private readonly organizationService = inject(OrganizationService);
  private readonly branchService = inject(BranchService);
  private readonly customerService = inject(CustomerService);
  private readonly itemService = inject(ItemService);
  private readonly discountService = inject(DiscountService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly fieldError = fieldError;

  protected readonly discountCodeCharPattern = DISCOUNT_CODE_CHAR_PATTERN;
  protected readonly decimalCharPattern = DECIMAL_CHAR_PATTERN;

  protected readonly form = this.formBuilder.nonNullable.group({
    organizationId: ['', [Validators.required]],
    associatedWith: ['organization' as 'organization' | 'branch', [Validators.required]],
    branchId: [''],
    discountScope: ['general' as DiscountScope, [Validators.required]],
    customerId: [''],
    itemId: [''],
    discountCode: ['', [Validators.required, Validators.minLength(2), Validators.maxLength(30), Validators.pattern(DISCOUNT_CODE_PATTERN)]],
    discountName: ['', [Validators.required, Validators.minLength(2), Validators.maxLength(150)]],
    description: ['', [Validators.maxLength(500)]],
    discountValueType: ['percentage' as DiscountValueType, [Validators.required]],
    discountValue: ['', [Validators.required, Validators.min(0)]],
    currencyCode: [''],
    effectiveFrom: ['', [Validators.required]],
    effectiveTo: [''],
    remarks: ['', [Validators.maxLength(500)]],
    // Edit-only (hidden on create - a brand new discount is always active).
    discountStatus: ['active' as 'active' | 'inactive'],
  });

  protected readonly organizations = signal<OrganizationListItem[]>([]);
  protected readonly branches = signal<{ id: string; branchName: string; branchCode: string }[]>([]);
  protected readonly customers = signal<{ id: string; customerName: string; customerCode: string }[]>([]);
  protected readonly items = signal<{ id: string; itemName: string; itemCode: string }[]>([]);
  protected readonly currencies = signal<CommonMaster[]>([]);

  protected readonly organizationOptions = computed<SelectOption[]>(() =>
    this.organizations()
      .filter((organization) => organization.organizationStatus === 'active')
      .map((organization) => ({ value: organization.id, label: `${organization.organizationName} (${organization.organizationCode})` })),
  );
  protected readonly branchOptions = computed<SelectOption[]>(() =>
    this.branches().map((branch) => ({ value: branch.id, label: `${branch.branchCode} - ${branch.branchName}` })),
  );
  protected readonly customerOptions = computed<SelectOption[]>(() =>
    this.customers().map((customer) => ({ value: customer.id, label: `${customer.customerCode} - ${customer.customerName}` })),
  );
  protected readonly itemOptions = computed<SelectOption[]>(() =>
    this.items().map((item) => ({ value: item.id, label: `${item.itemCode} - ${item.itemName}` })),
  );
  protected readonly currencyOptions = computed<SelectOption[]>(() => toCodeSelectOptions(this.currencies()));

  protected readonly statusOptions = STATUS_OPTIONS;
  protected readonly associatedWithOptions = ASSOCIATED_WITH_OPTIONS;
  protected readonly discountScopeOptions = DISCOUNT_SCOPE_OPTIONS;
  protected readonly discountValueTypeOptions = DISCOUNT_VALUE_TYPE_OPTIONS;

  // Plain signals, not zero-dependency computed()s - tab 0/1's own templates read these
  // immediately, before the underlying control ever changes, so a computed() would cache that
  // first (wrong) answer forever instead of reacting to later changes. Same established pattern
  // as item-setup's isBranchScoped/isSlabBased.
  protected readonly isBranchScoped = signal(false);
  protected readonly needsCustomer = signal(false);
  protected readonly needsItem = signal(false);
  protected readonly isFlatAmount = signal(false);

  protected selectedOrganizationCode(): string | null {
    const id = this.form.controls.organizationId.value;
    return this.organizations().find((organization) => organization.id === id)?.organizationCode ?? null;
  }

  protected readonly isSubmitting = signal(false);
  protected readonly serverError = signal<string | null>(null);
  protected readonly confirmationOpen = signal(false);
  protected readonly savedSuccessfully = signal(false);
  protected readonly savedDiscountName = signal<string | null>(null);

  protected readonly isEditMode = signal(false);
  protected readonly loadingEditDetail = signal(false);
  protected readonly editDiscountId = signal<string | null>(null);

  protected readonly submitButtonLabel = computed(() => (this.isEditMode() ? 'Review & Save Changes' : 'Review & Create Discount'));
  protected readonly confirmModalTitle = computed(() => {
    if (this.savedSuccessfully()) return this.isEditMode() ? 'Discount Updated' : 'Discount Created';
    return this.isEditMode() ? 'Confirm Discount Changes' : 'Confirm Discount Details';
  });
  protected readonly confirmModalIntro = computed(() =>
    this.isEditMode() ? 'Please review the details below before the changes are saved.' : 'Please review the details below before the discount is created.',
  );
  protected readonly confirmSubmitLabel = computed(() => (this.isEditMode() ? 'Confirm & Save' : 'Confirm & Create'));

  protected readonly tabs = TABS;
  protected readonly activeTabIndex = signal(0);
  protected readonly isLastTab = computed(() => this.activeTabIndex() === this.tabs.length - 1);
  protected readonly stepperProgressPercent = computed(() => (this.activeTabIndex() / (this.tabs.length - 1)) * 100);

  constructor() {
    this.organizationService
      .listOrganizations()
      .pipe(takeUntilDestroyed())
      .subscribe((organizations) => {
        this.organizations.set(organizations);
        // A single available organization is the common case for most users - auto-select it
        // (rather than forcing an extra click on a dropdown with only one option) and leave
        // "Associated With" on its existing default of "Whole Organization". Skipped in edit mode
        // so this never races with applyEditDetail's own patchValue for the saved record.
        if (!this.isEditMode() && organizations.length === 1 && !this.form.controls.organizationId.value) {
          this.form.controls.organizationId.setValue(organizations[0].id);
        }
      });

    this.loadStaticMaster('CURRENCY', this.currencies);

    this.form.controls.organizationId.valueChanges.pipe(takeUntilDestroyed()).subscribe((organizationId) => this.onOrganizationChange(organizationId));
    this.form.controls.associatedWith.valueChanges.pipe(takeUntilDestroyed()).subscribe(() => this.onAssociatedWithChange());
    this.form.controls.discountScope.valueChanges.pipe(takeUntilDestroyed()).subscribe(() => this.onDiscountScopeChange());
    this.form.controls.discountValueType.valueChanges.pipe(takeUntilDestroyed()).subscribe(() => this.onDiscountValueTypeChange());

    const routeDiscountId = this.route.snapshot.paramMap.get('discountId');
    if (routeDiscountId) {
      this.isEditMode.set(true);
      this.editDiscountId.set(routeDiscountId);
      this.loadingEditDetail.set(true);
      this.editModeReady = this.initializeEditMode(routeDiscountId);
    }
  }

  private editModeReady?: Promise<void>;

  private async initializeEditMode(discountId: string): Promise<void> {
    try {
      const detail = await firstValueFrom(this.discountService.getDiscountForEdit(discountId));
      if (!detail) {
        this.serverError.set('No discount was found to edit.');
        return;
      }
      await this.applyEditDetail(detail);
    } catch (error) {
      this.serverError.set(extractApiError(error as HttpErrorResponse).message);
    } finally {
      this.loadingEditDetail.set(false);
    }
  }

  private async applyEditDetail(detail: DiscountEditDetail): Promise<void> {
    this.form.patchValue(
      {
        organizationId: detail.organizationId,
        associatedWith: detail.branchId ? 'branch' : 'organization',
        discountScope: detail.discountScope,
        discountCode: detail.discountCode,
        discountName: detail.discountName,
        description: detail.description ?? '',
        discountValueType: detail.discountValueType,
        discountValue: String(detail.discountValue),
        currencyCode: detail.currencyCode ?? '',
        effectiveFrom: detail.effectiveFrom,
        effectiveTo: detail.effectiveTo ?? '',
        remarks: detail.remarks ?? '',
        discountStatus: detail.discountStatus,
      },
      { emitEvent: false },
    );

    this.isBranchScoped.set(!!detail.branchId);
    this.needsCustomer.set(detail.discountScope === 'customer' || detail.discountScope === 'customer_item');
    this.needsItem.set(detail.discountScope === 'item' || detail.discountScope === 'customer_item');
    this.isFlatAmount.set(detail.discountValueType === 'flat_amount');

    await this.loadBranchOptions(detail.organizationId);
    if (detail.branchId) {
      this.form.controls.branchId.setValue(detail.branchId, { emitEvent: false });
    }

    if (this.needsCustomer()) {
      await this.loadCustomerOptions(detail.organizationId);
      this.form.controls.customerId.setValue(detail.customerId ?? '', { emitEvent: false });
    }
    if (this.needsItem()) {
      await this.loadItemOptions(detail.organizationId);
      this.form.controls.itemId.setValue(detail.itemId ?? '', { emitEvent: false });
    }
  }

  private loadStaticMaster(masterType: string, target: ReturnType<typeof signal<CommonMaster[]>>): void {
    this.platformService
      .getMasters(masterType)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((masters) => target.set(masters));
  }

  private async loadBranchOptions(organizationId: string): Promise<void> {
    if (!organizationId) {
      this.branches.set([]);
      return;
    }
    const branches = await firstValueFrom(this.branchService.listParentBranchOptions(organizationId));
    this.branches.set(branches);
  }

  private async loadCustomerOptions(organizationId: string): Promise<void> {
    if (!organizationId) {
      this.customers.set([]);
      return;
    }
    const result = await firstValueFrom(
      this.customerService.listCustomers({
        filters: { organizationId, customerStatus: 'active' },
        sortColumn: 'customerName',
        sortDirection: 'asc',
        page: 1,
        pageSize: 100,
      }),
    );
    this.customers.set(result.items);
  }

  private async loadItemOptions(organizationId: string): Promise<void> {
    if (!organizationId) {
      this.items.set([]);
      return;
    }
    const result = await firstValueFrom(
      this.itemService.listItems({
        filters: { organizationId, itemStatus: 'active' },
        sortColumn: 'itemName',
        sortDirection: 'asc',
        page: 1,
        pageSize: 100,
      }),
    );
    this.items.set(result.items);
  }

  private onOrganizationChange(organizationId: string): void {
    const previousBranch = this.form.controls.branchId.value;
    if (previousBranch) {
      this.form.controls.branchId.setValue('', { emitEvent: false });
    }
    const previousCustomer = this.form.controls.customerId.value;
    if (previousCustomer) {
      this.form.controls.customerId.setValue('', { emitEvent: false });
    }
    const previousItem = this.form.controls.itemId.value;
    if (previousItem) {
      this.form.controls.itemId.setValue('', { emitEvent: false });
    }
    void this.loadBranchOptions(organizationId);
    if (this.needsCustomer()) void this.loadCustomerOptions(organizationId);
    if (this.needsItem()) void this.loadItemOptions(organizationId);
  }

  private onAssociatedWithChange(): void {
    const isBranch = this.form.controls.associatedWith.value === 'branch';
    this.isBranchScoped.set(isBranch);
    if (!isBranch) {
      this.form.controls.branchId.setValue('', { emitEvent: false });
    }
  }

  private onDiscountScopeChange(): void {
    const scope = this.form.controls.discountScope.value;
    const needsCustomer = scope === 'customer' || scope === 'customer_item';
    const needsItem = scope === 'item' || scope === 'customer_item';

    this.needsCustomer.set(needsCustomer);
    this.needsItem.set(needsItem);

    if (!needsCustomer) {
      this.form.controls.customerId.setValue('', { emitEvent: false });
    } else if (this.customers().length === 0) {
      void this.loadCustomerOptions(this.form.controls.organizationId.value);
    }

    if (!needsItem) {
      this.form.controls.itemId.setValue('', { emitEvent: false });
    } else if (this.items().length === 0) {
      void this.loadItemOptions(this.form.controls.organizationId.value);
    }
  }

  private onDiscountValueTypeChange(): void {
    const isFlat = this.form.controls.discountValueType.value === 'flat_amount';
    this.isFlatAmount.set(isFlat);
    if (!isFlat) {
      this.form.controls.currencyCode.setValue('', { emitEvent: false });
    }
  }

  protected organizationIdError(): string | null {
    return this.fieldError(this.form.controls.organizationId, { required: 'Please select an organization' });
  }

  protected branchIdError(): string | null {
    const control = this.form.controls.branchId;
    if (!control || !(control.touched || control.dirty)) return null;
    if (control.hasError('server')) return control.getError('server') as string;
    if (this.isBranchScoped() && !control.value) return 'Please select a branch';
    return null;
  }

  protected customerIdError(): string | null {
    const control = this.form.controls.customerId;
    if (!control || !(control.touched || control.dirty)) return null;
    if (control.hasError('server')) return control.getError('server') as string;
    if (this.needsCustomer() && !control.value) return 'Please select a customer';
    return null;
  }

  protected itemIdError(): string | null {
    const control = this.form.controls.itemId;
    if (!control || !(control.touched || control.dirty)) return null;
    if (control.hasError('server')) return control.getError('server') as string;
    if (this.needsItem() && !control.value) return 'Please select an item';
    return null;
  }

  protected discountCodeError(): string | null {
    return this.fieldError(this.form.controls.discountCode, {
      required: 'Discount Code is required',
      minlength: 'Discount Code must be at least 2 characters long',
      pattern: 'Only uppercase letters, numbers, hyphens and underscores are allowed',
    });
  }

  protected discountNameError(): string | null {
    return this.fieldError(this.form.controls.discountName, {
      required: 'Discount Name is required',
      minlength: 'Discount Name must be at least 2 characters long',
    });
  }

  protected discountValueError(): string | null {
    const control = this.form.controls.discountValue;
    if (control.hasError('server')) return control.getError('server') as string;
    if (!(control.touched || control.dirty)) return null;
    if (control.hasError('required')) return 'Discount Value is required';
    if (control.hasError('min')) return 'Discount Value cannot be negative';
    if (this.form.controls.discountValueType.value === 'percentage' && Number(control.value) > 100) {
      return 'A percentage discount cannot be more than 100';
    }
    return null;
  }

  protected currencyCodeError(): string | null {
    const control = this.form.controls.currencyCode;
    if (!control || !(control.touched || control.dirty)) return null;
    if (control.hasError('server')) return control.getError('server') as string;
    if (this.isFlatAmount() && !control.value) return 'Currency is required for a flat amount discount';
    return null;
  }

  protected effectiveFromError(): string | null {
    return this.fieldError(this.form.controls.effectiveFrom, { required: 'Effective From date is required' });
  }

  protected effectiveToError(): string | null {
    const control = this.form.controls.effectiveTo;
    if (!control || !(control.touched || control.dirty)) return null;
    if (control.hasError('server')) return control.getError('server') as string;
    const from = this.form.controls.effectiveFrom.value;
    if (control.value && from && control.value < from) return 'Effective To date must be on or after the Effective From date';
    return null;
  }

  protected async goToDiscountList(): Promise<void> {
    await this.router.navigate(['/dashboard/discounts']);
  }

  private buildRequest(): UpdateDiscountRequest {
    const value = this.form.getRawValue();

    return {
      organizationId: value.organizationId,
      branchId: value.associatedWith === 'branch' ? value.branchId || undefined : undefined,
      discountScope: value.discountScope,
      customerId: this.needsCustomer() ? value.customerId || undefined : undefined,
      itemId: this.needsItem() ? value.itemId || undefined : undefined,
      discountCode: value.discountCode,
      discountName: value.discountName,
      description: value.description || undefined,
      discountValueType: value.discountValueType,
      discountValue: Number(value.discountValue),
      currencyCode: value.discountValueType === 'flat_amount' ? value.currencyCode || undefined : undefined,
      effectiveFrom: value.effectiveFrom,
      effectiveTo: value.effectiveTo || undefined,
      remarks: value.remarks || undefined,
      discountStatus: this.isEditMode() ? value.discountStatus : undefined,
    };
  }

  private static readonly SERVER_FIELD_MAP: Record<string, string> = {};

  private resolveControl(field: string) {
    const mapped = DiscountSetupPage.SERVER_FIELD_MAP[field] ?? field;
    return this.form.get(mapped);
  }

  protected goToTab(index: number): void {
    this.activeTabIndex.set(index);
  }

  protected goBack(): void {
    this.activeTabIndex.update((index) => Math.max(0, index - 1));
  }

  protected goNext(): void {
    const index = this.activeTabIndex();
    let valid = true;

    for (const name of TAB_FIELD_NAMES[index]) {
      const control = this.form.get(name);
      control?.markAsTouched();
      if (control?.invalid) valid = false;
    }

    if (index === 0 && this.isBranchScoped() && !this.form.controls.branchId.value) valid = false;
    if (index === 0 && this.needsCustomer() && !this.form.controls.customerId.value) valid = false;
    if (index === 0 && this.needsItem() && !this.form.controls.itemId.value) valid = false;
    if (index === 1 && this.isFlatAmount() && !this.form.controls.currencyCode.value) valid = false;
    if (index === 1 && this.isPercentageOverLimit()) valid = false;

    if (!valid) {
      this.focusFirstInvalidField();
      return;
    }

    if (index < this.tabs.length - 1) {
      this.activeTabIndex.set(index + 1);
    }
  }

  private isPercentageOverLimit(): boolean {
    const value = this.form.controls.discountValue.value;
    return this.form.controls.discountValueType.value === 'percentage' && !!value && Number(value) > 100;
  }

  private formIsInvalid(): boolean {
    return (
      this.form.invalid ||
      (this.isBranchScoped() && !this.form.controls.branchId.value) ||
      (this.needsCustomer() && !this.form.controls.customerId.value) ||
      (this.needsItem() && !this.form.controls.itemId.value) ||
      (this.isFlatAmount() && !this.form.controls.currencyCode.value) ||
      this.isPercentageOverLimit()
    );
  }

  private firstInvalidTabIndex(): number {
    if (this.isBranchScoped() && !this.form.controls.branchId.value) return 0;
    if (this.needsCustomer() && !this.form.controls.customerId.value) return 0;
    if (this.needsItem() && !this.form.controls.itemId.value) return 0;
    if (this.isFlatAmount() && !this.form.controls.currencyCode.value) return 1;
    if (this.isPercentageOverLimit()) return 1;
    for (let index = 0; index < TAB_FIELD_NAMES.length; index += 1) {
      if (TAB_FIELD_NAMES[index].some((name) => this.form.get(name)?.invalid)) return index;
    }
    return 0;
  }

  private tabIndexForServerField(field: string): number {
    const mapped = DiscountSetupPage.SERVER_FIELD_MAP[field] ?? field;
    const index = TAB_FIELD_NAMES.findIndex((names) => names.includes(mapped));
    return index === -1 ? 0 : index;
  }

  private focusFirstInvalidField(): void {
    setTimeout(() => {
      const firstInvalid = document.querySelector('.is-invalid') as HTMLElement | null;
      firstInvalid?.focus();
    });
  }

  private markEverythingTouched(): void {
    this.form.markAllAsTouched();
  }

  protected openConfirmation(): void {
    this.serverError.set(null);

    if (this.formIsInvalid()) {
      // A red label under one field is easy to miss, especially when it's on a tab that's not
      // currently visible or scrolled out of view - without this, clicking the button can look
      // like it did nothing at all. This banner is always visible at the top of the form.
      this.serverError.set('Please fill in all required fields before continuing.');
      this.markEverythingTouched();
      this.activeTabIndex.set(this.firstInvalidTabIndex());
      this.focusFirstInvalidField();
      return;
    }

    this.confirmationOpen.set(true);
  }

  protected closeConfirmation(): void {
    this.confirmationOpen.set(false);
  }

  protected async confirmAndSubmit(): Promise<void> {
    await this.onSubmit();
  }

  protected scopeLabel(scope: DiscountScope): string {
    return this.discountScopeOptions.find((option) => option.value === scope)?.label ?? scope;
  }

  protected confirmationSummary() {
    const value = this.form.getRawValue();
    const findLabel = (options: SelectOption[], optionValue: string) => options.find((option) => option.value === optionValue)?.label ?? optionValue;

    return {
      organization: findLabel(this.organizationOptions(), value.organizationId),
      branch: value.associatedWith === 'branch' ? findLabel(this.branchOptions(), value.branchId) : 'Whole Organization',
      scope: this.scopeLabel(value.discountScope),
      customer: this.needsCustomer() ? findLabel(this.customerOptions(), value.customerId) : null,
      item: this.needsItem() ? findLabel(this.itemOptions(), value.itemId) : null,
      discountCode: value.discountCode,
      discountName: value.discountName,
      value:
        value.discountValueType === 'percentage'
          ? `${value.discountValue} %`
          : `${value.discountValue} ${value.currencyCode}`.trim(),
      effectiveFrom: value.effectiveFrom,
      effectiveTo: value.effectiveTo || 'Open-ended',
      status: this.isEditMode() ? findLabel(this.statusOptions, value.discountStatus) : null,
    };
  }

  protected async onSubmit(): Promise<void> {
    this.serverError.set(null);

    if (this.formIsInvalid()) {
      this.confirmationOpen.set(false);
      this.markEverythingTouched();
      this.activeTabIndex.set(this.firstInvalidTabIndex());
      this.focusFirstInvalidField();
      return;
    }

    this.isSubmitting.set(true);

    try {
      const request = this.buildRequest();
      const discountId = this.editDiscountId();
      const saved =
        this.isEditMode() && discountId
          ? await this.discountService.updateDiscount(discountId, request)
          : await this.discountService.createDiscount(request);

      this.savedDiscountName.set(saved.discountName);
      this.savedSuccessfully.set(true);
    } catch (error) {
      this.confirmationOpen.set(false);
      const details = extractApiError(error as HttpErrorResponse);
      this.serverError.set(details.message);

      let firstErrorField: string | null = null;
      for (const fieldError of details.fieldErrors) {
        const control = this.resolveControl(fieldError.field);
        if (control) {
          control.setErrors({ server: fieldError.message });
          control.markAsTouched();
          firstErrorField ??= fieldError.field;
        }
      }

      if (firstErrorField) {
        this.activeTabIndex.set(this.tabIndexForServerField(firstErrorField));
        this.focusFirstInvalidField();
      }
    } finally {
      this.isSubmitting.set(false);
    }
  }

  protected async goToDashboardAfterSave(): Promise<void> {
    await this.router.navigate(['/dashboard']);
  }

  protected async goToListAfterSave(): Promise<void> {
    await this.router.navigate(['/dashboard/discounts']);
  }
}
