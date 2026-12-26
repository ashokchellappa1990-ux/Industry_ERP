import type { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormBuilder, FormsModule, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { BranchService } from '../../../../core/services/branch.service';
import { ItemService } from '../../../../core/services/item.service';
import { OrganizationService } from '../../../../core/services/organization.service';
import { PlatformService } from '../../../../core/services/platform.service';
import { AlertComponent } from '../../../../shared/components/alerts/alert/alert';
import { ButtonComponent } from '../../../../shared/components/buttons/button/button';
import type { SelectOption } from '../../../../shared/components/dropdowns/select/select';
import { SelectComponent } from '../../../../shared/components/dropdowns/select/select';
import { FileDropzoneComponent } from '../../../../shared/components/file-dropzone/file-dropzone';
import { TextInputComponent } from '../../../../shared/components/inputs/text-input/text-input';
import { AppLoaderComponent } from '../../../../shared/components/loader/app-loader';
import { ModalComponent } from '../../../../shared/components/modals/modal/modal';
import { PageHeaderComponent } from '../../../../shared/components/page-header/page-header';
import type { CommonMaster } from '../../../../shared/models/common-master.model';
import type { ItemCategory, ItemEditDetail, ItemGstRateType, ItemTaxSlabRequest, UpdateItemRequest } from '../../../../shared/models/item.model';
import type { OrganizationListItem } from '../../../../shared/models/organization.model';
import { extractApiError } from '../../../../shared/utilities/api-error.util';
import { fieldError } from '../../../../shared/utilities/form-error.util';

const ITEM_CODE_PATTERN = /^[A-Z0-9_-]+$/;
const ITEM_NAME_PATTERN = /^[A-Za-z0-9 .&'/-]+$/;
const HSN_CODE_PATTERN = /^(\d{4}|\d{6}|\d{8})$/;

const ITEM_CODE_CHAR_PATTERN = /[A-Z0-9_-]/;
const ITEM_NAME_CHAR_PATTERN = /[A-Za-z0-9 .&'/-]/;
const HSN_CODE_CHAR_PATTERN = /[0-9]/;
const DECIMAL_CHAR_PATTERN = /[0-9.]/;

const MAX_ITEM_IMAGE_SIZE_BYTES = 5 * 1024 * 1024;
const ACCEPTED_ITEM_IMAGE_TYPES = ['image/png', 'image/jpeg', 'image/webp'];

export interface ItemSetupTab {
  label: string;
}

const TABS: ItemSetupTab[] = [
  { label: 'Organization & Scope' },
  { label: 'Basic Information' },
  { label: 'Stock, Tax & Pricing' },
  { label: 'Image & Additional Info' },
];

// Which flattened form controls belong to each tab, so "Next" can validate just that tab.
const TAB_FIELD_NAMES: string[][] = [
  ['organizationId', 'associatedWith', 'branchId'],
  ['itemCode', 'itemName', 'displayName', 'itemTypeId', 'itemCategoryId', 'baseUomId', 'shortDescription'],
  [
    'isStockItem',
    'hsnCode',
    'gstRateType',
    'gstRatePercent',
    'taxSlabs',
    'reorderLevel',
    'minimumStockLevel',
    'maximumStockLevel',
    'standardPurchaseRate',
    'standardSalesRate',
    'currencyCode',
  ],
  ['remarks', 'itemStatus'],
];

// A fixed system status (a DB check constraint on items.item_status), not a common_masters list -
// the same two options the item list page's own status filter already uses.
const STATUS_OPTIONS: SelectOption[] = [
  { value: 'active', label: 'Active' },
  { value: 'inactive', label: 'Inactive' },
];

const ASSOCIATED_WITH_OPTIONS: SelectOption[] = [
  { value: 'organization', label: 'Whole Organization' },
  { value: 'branch', label: 'Specific Branch' },
];

const GST_RATE_TYPE_OPTIONS: SelectOption[] = [
  { value: 'flat', label: 'Flat' },
  { value: 'slab', label: 'Slab Based' },
];

// A plain function (not a class method) so it can be called from a field initializer before the
// class's own methods would otherwise be guaranteed available. Builds one tax slab row: a minimum
// value, an optional maximum value (blank = "and above", meant for the topmost tier), and the GST
// percent applicable to that range. No required validators here - "required when slab-based" is
// enforced separately (see slabFieldsError()), the same toggleable-required pattern this form
// already uses elsewhere, so an untouched slab row never makes the form invalid while Flat is
// selected.
function createTaxSlabGroup(formBuilder: FormBuilder, initial?: { minValue?: number; maxValue?: number; gstPercent?: number }) {
  return formBuilder.nonNullable.group({
    minValue: [initial?.minValue !== undefined ? String(initial.minValue) : '', [Validators.min(0)]],
    maxValue: [initial?.maxValue !== undefined ? String(initial.maxValue) : '', [Validators.min(0)]],
    gstPercent: [initial?.gstPercent !== undefined ? String(initial.gstPercent) : '', [Validators.min(0), Validators.max(100)]],
  });
}

function toTaxSlabRequest(slab: { minValue: string; maxValue: string; gstPercent: string }): ItemTaxSlabRequest {
  return {
    minValue: Number(slab.minValue),
    maxValue: slab.maxValue ? Number(slab.maxValue) : undefined,
    gstPercent: Number(slab.gstPercent),
  };
}

function toSelectOptions(masters: CommonMaster[]): SelectOption[] {
  return masters.map((master) => ({ value: master.id, label: master.masterName }));
}

function toCodeSelectOptions(masters: CommonMaster[]): SelectOption[] {
  return masters.map((master) => ({ value: master.masterCode, label: master.masterName }));
}

// Turns the organization's flat item-category list into a single indented dropdown - pure
// display formatting computed client-side, no business logic. Depth is shown via leading dashes
// (e.g. "— Aggregates", "— — 20mm Metal"); sibling ordering follows displayOrder then name.
function buildIndentedCategoryOptions(categories: ItemCategory[]): SelectOption[] {
  const byParent = new Map<string | null, ItemCategory[]>();
  for (const category of categories) {
    const siblings = byParent.get(category.parentCategoryId) ?? [];
    siblings.push(category);
    byParent.set(category.parentCategoryId, siblings);
  }
  for (const siblings of byParent.values()) {
    siblings.sort((a, b) => a.displayOrder - b.displayOrder || a.categoryName.localeCompare(b.categoryName));
  }

  const options: SelectOption[] = [];
  const visit = (parentId: string | null, depth: number) => {
    for (const category of byParent.get(parentId) ?? []) {
      const prefix = depth > 0 ? `${'— '.repeat(depth)}` : '';
      options.push({ value: category.id, label: `${prefix}${category.categoryName}` });
      visit(category.id, depth + 1);
    }
  };
  visit(null, 0);
  return options;
}

@Component({
  selector: 'app-item-setup-page',
  imports: [
    ReactiveFormsModule,
    FormsModule,
    AlertComponent,
    ButtonComponent,
    SelectComponent,
    TextInputComponent,
    FileDropzoneComponent,
    PageHeaderComponent,
    ModalComponent,
    AppLoaderComponent,
  ],
  templateUrl: './item-setup.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ItemSetupPage {
  private readonly formBuilder = inject(FormBuilder);
  private readonly platformService = inject(PlatformService);
  private readonly organizationService = inject(OrganizationService);
  private readonly branchService = inject(BranchService);
  private readonly itemService = inject(ItemService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly fieldError = fieldError;

  protected readonly itemCodeCharPattern = ITEM_CODE_CHAR_PATTERN;
  protected readonly itemNameCharPattern = ITEM_NAME_CHAR_PATTERN;
  protected readonly hsnCodeCharPattern = HSN_CODE_CHAR_PATTERN;
  protected readonly decimalCharPattern = DECIMAL_CHAR_PATTERN;

  protected readonly form = this.formBuilder.nonNullable.group({
    organizationId: ['', [Validators.required]],
    associatedWith: ['organization' as 'organization' | 'branch', [Validators.required]],
    branchId: [''],
    itemCode: ['', [Validators.required, Validators.minLength(2), Validators.maxLength(30), Validators.pattern(ITEM_CODE_PATTERN)]],
    itemName: ['', [Validators.required, Validators.minLength(2), Validators.maxLength(150), Validators.pattern(ITEM_NAME_PATTERN)]],
    displayName: ['', [Validators.maxLength(150), Validators.pattern(ITEM_NAME_PATTERN)]],
    itemTypeId: ['', [Validators.required]],
    itemCategoryId: [''],
    baseUomId: ['', [Validators.required]],
    shortDescription: ['', [Validators.maxLength(500)]],
    isStockItem: [true],
    hsnCode: ['', [Validators.pattern(HSN_CODE_PATTERN)]],
    gstRateType: ['flat' as ItemGstRateType, [Validators.required]],
    gstRatePercent: ['', [Validators.min(0), Validators.max(100)]],
    taxSlabs: this.formBuilder.array([createTaxSlabGroup(this.formBuilder)]),
    reorderLevel: ['', [Validators.min(0)]],
    minimumStockLevel: ['', [Validators.min(0)]],
    maximumStockLevel: ['', [Validators.min(0)]],
    standardPurchaseRate: ['', [Validators.min(0)]],
    standardSalesRate: ['', [Validators.min(0)]],
    currencyCode: [''],
    remarks: ['', [Validators.maxLength(500)]],
    // Edit-only (hidden on create - a brand new item is always active).
    itemStatus: ['active' as 'active' | 'inactive'],
  });

  protected readonly organizations = signal<OrganizationListItem[]>([]);
  protected readonly branches = signal<{ id: string; branchName: string; branchCode: string }[]>([]);
  protected readonly itemTypes = signal<CommonMaster[]>([]);
  protected readonly uoms = signal<CommonMaster[]>([]);
  protected readonly currencies = signal<CommonMaster[]>([]);
  protected readonly itemCategories = signal<ItemCategory[]>([]);

  protected readonly organizationOptions = computed<SelectOption[]>(() =>
    this.organizations()
      .filter((organization) => organization.organizationStatus === 'active')
      .map((organization) => ({ value: organization.id, label: `${organization.organizationName} (${organization.organizationCode})` })),
  );
  protected readonly branchOptions = computed<SelectOption[]>(() =>
    this.branches().map((branch) => ({ value: branch.id, label: `${branch.branchCode} - ${branch.branchName}` })),
  );
  protected readonly itemTypeOptions = computed(() => toSelectOptions(this.itemTypes()));
  protected readonly uomOptions = computed(() => toSelectOptions(this.uoms()));
  protected readonly currencyOptions = computed<SelectOption[]>(() => [{ value: '', label: 'Not specified' }, ...toCodeSelectOptions(this.currencies())]);
  // The organization's category tree, indented for display - shared by the picker (with a leading
  // placeholder) and the "view existing categories" list inside the Add Category popup (without one).
  protected readonly categoryTreeOptions = computed<SelectOption[]>(() => buildIndentedCategoryOptions(this.itemCategories()));
  protected readonly itemCategoryOptions = computed<SelectOption[]>(() => [{ value: '', label: 'No category' }, ...this.categoryTreeOptions()]);
  protected readonly newCategoryParentOptions = computed<SelectOption[]>(() => [
    { value: '', label: 'No parent / top level' },
    ...this.categoryTreeOptions(),
  ]);
  protected readonly statusOptions = STATUS_OPTIONS;
  protected readonly associatedWithOptions = ASSOCIATED_WITH_OPTIONS;
  protected readonly gstRateTypeOptions = GST_RATE_TYPE_OPTIONS;

  // A plain signal, not a computed() over the control's value - tab 0's own template reads this
  // immediately, before "Associated With" ever changes, so a zero-dependency computed() would
  // cache that first (wrong) answer forever instead of reacting to later changes.
  protected readonly isBranchScoped = signal(false);

  // Same reasoning as isBranchScoped above - a plain signal kept in sync via valueChanges.
  protected readonly isSlabBased = signal(false);
  protected readonly stockPlanningFieldsEnabled = signal(true);

  protected get taxSlabsArray() {
    return this.form.controls.taxSlabs;
  }

  protected selectedOrganizationCode(): string | null {
    const id = this.form.controls.organizationId.value;
    return this.organizations().find((organization) => organization.id === id)?.organizationCode ?? null;
  }

  protected readonly addCategoryModalOpen = signal(false);
  protected readonly newCategoryName = signal('');
  protected readonly newCategoryParentId = signal('');
  protected readonly addCategoryError = signal<string | null>(null);
  protected readonly addCategorySubmitting = signal(false);

  protected readonly selectedImageFile = signal<File | null>(null);
  protected readonly imagePreviewUrl = signal<string | null>(null);
  protected readonly imageFileError = signal<string | null>(null);
  protected readonly existingImagePresent = signal(false);
  protected readonly imageUploadWarning = signal(false);

  protected readonly isSubmitting = signal(false);
  protected readonly serverError = signal<string | null>(null);
  protected readonly confirmationOpen = signal(false);
  protected readonly savedSuccessfully = signal(false);
  protected readonly savedItemName = signal<string | null>(null);

  protected readonly isEditMode = signal(false);
  protected readonly loadingEditDetail = signal(false);
  protected readonly editItemId = signal<string | null>(null);

  protected readonly submitButtonLabel = computed(() => (this.isEditMode() ? 'Review & Save Changes' : 'Review & Create Item'));
  protected readonly confirmModalTitle = computed(() => {
    if (this.savedSuccessfully()) return this.isEditMode() ? 'Item Updated' : 'Item Created';
    return this.isEditMode() ? 'Confirm Item Changes' : 'Confirm Item Details';
  });
  protected readonly confirmModalIntro = computed(() =>
    this.isEditMode() ? 'Please review the details below before the changes are saved.' : 'Please review the details below before the item is created.',
  );
  protected readonly confirmSubmitLabel = computed(() => (this.isEditMode() ? 'Confirm & Save' : 'Confirm & Create'));

  protected readonly tabs = TABS;
  protected readonly activeTabIndex = signal(0);
  protected readonly isLastTab = computed(() => this.activeTabIndex() === this.tabs.length - 1);
  protected readonly stepperProgressPercent = computed(() => (this.activeTabIndex() / (this.tabs.length - 1)) * 100);

  private editModeReady?: Promise<void>;

  constructor() {
    this.destroyRef.onDestroy(() => this.revokeImagePreview());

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

    this.loadStaticMaster('ITEM_TYPE', this.itemTypes);
    this.loadStaticMaster('UOM', this.uoms);
    this.loadStaticMaster('CURRENCY', this.currencies);

    this.form.controls.organizationId.valueChanges.pipe(takeUntilDestroyed()).subscribe((organizationId) => this.onOrganizationChange(organizationId));
    this.form.controls.associatedWith.valueChanges.pipe(takeUntilDestroyed()).subscribe(() => this.onAssociatedWithChange());
    this.form.controls.gstRateType.valueChanges.pipe(takeUntilDestroyed()).subscribe(() => this.onGstRateTypeChange());
    this.form.controls.isStockItem.valueChanges.pipe(takeUntilDestroyed()).subscribe((isStockItem) => this.applyStockPlanningFieldsEnabled(isStockItem));
    this.applyStockPlanningFieldsEnabled(this.form.controls.isStockItem.value);

    const routeItemId = this.route.snapshot.paramMap.get('itemId');
    if (routeItemId) {
      this.isEditMode.set(true);
      this.editItemId.set(routeItemId);
      this.loadingEditDetail.set(true);
      this.editModeReady = this.initializeEditMode(routeItemId);
    }
  }

  private async initializeEditMode(itemId: string): Promise<void> {
    try {
      const detail = await firstValueFrom(this.itemService.getItemForEdit(itemId));
      if (!detail) {
        this.serverError.set('No item was found to edit.');
        return;
      }
      await this.applyEditDetail(detail);
    } catch (error) {
      this.serverError.set(extractApiError(error as HttpErrorResponse).message);
    } finally {
      this.loadingEditDetail.set(false);
    }
  }

  private async applyEditDetail(detail: ItemEditDetail): Promise<void> {
    this.form.patchValue(
      {
        organizationId: detail.organizationId,
        associatedWith: detail.branchId ? 'branch' : 'organization',
        itemCode: detail.itemCode,
        itemName: detail.itemName,
        displayName: detail.displayName ?? '',
        itemTypeId: detail.itemTypeId,
        baseUomId: detail.baseUomId,
        shortDescription: detail.shortDescription ?? '',
        isStockItem: detail.isStockItem,
        hsnCode: detail.hsnCode ?? '',
        gstRateType: detail.gstRateType ?? 'flat',
        gstRatePercent: detail.gstRatePercent !== undefined && detail.gstRatePercent !== null ? String(detail.gstRatePercent) : '',
        reorderLevel: detail.reorderLevel !== undefined && detail.reorderLevel !== null ? String(detail.reorderLevel) : '',
        minimumStockLevel: detail.minimumStockLevel !== undefined && detail.minimumStockLevel !== null ? String(detail.minimumStockLevel) : '',
        maximumStockLevel: detail.maximumStockLevel !== undefined && detail.maximumStockLevel !== null ? String(detail.maximumStockLevel) : '',
        standardPurchaseRate: detail.standardPurchaseRate !== undefined && detail.standardPurchaseRate !== null ? String(detail.standardPurchaseRate) : '',
        standardSalesRate: detail.standardSalesRate !== undefined && detail.standardSalesRate !== null ? String(detail.standardSalesRate) : '',
        currencyCode: detail.currencyCode ?? '',
        remarks: detail.remarks ?? '',
        itemStatus: detail.itemStatus,
      },
      { emitEvent: false },
    );

    this.isBranchScoped.set(!!detail.branchId);
    await this.loadBranchOptions(detail.organizationId);
    if (detail.branchId) {
      this.form.controls.branchId.setValue(detail.branchId, { emitEvent: false });
    }

    await this.loadCategoryOptions(detail.organizationId);
    this.form.controls.itemCategoryId.setValue(detail.itemCategoryId ?? '', { emitEvent: false });

    this.isSlabBased.set(detail.gstRateType === 'slab');
    this.applyStockPlanningFieldsEnabled(detail.isStockItem);

    this.taxSlabsArray.clear({ emitEvent: false });
    const slabsToLoad = detail.taxSlabs.length > 0 ? detail.taxSlabs : [undefined];
    for (const slab of slabsToLoad) {
      this.taxSlabsArray.push(createTaxSlabGroup(this.formBuilder, slab), { emitEvent: false });
    }

    this.existingImagePresent.set(detail.hasImage);
    if (detail.hasImage) {
      await this.loadExistingImagePreview(detail.id);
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

  private async loadCategoryOptions(organizationId: string): Promise<void> {
    if (!organizationId) {
      this.itemCategories.set([]);
      return;
    }
    const categories = await firstValueFrom(this.itemService.listItemCategories(organizationId));
    this.itemCategories.set(categories);
  }

  private onOrganizationChange(organizationId: string): void {
    const previousBranch = this.form.controls.branchId.value;
    if (previousBranch) {
      this.form.controls.branchId.setValue('', { emitEvent: false });
    }
    const previousCategory = this.form.controls.itemCategoryId.value;
    if (previousCategory) {
      this.form.controls.itemCategoryId.setValue('', { emitEvent: false });
    }
    void this.loadBranchOptions(organizationId);
    void this.loadCategoryOptions(organizationId);
  }

  private onAssociatedWithChange(): void {
    const isBranch = this.form.controls.associatedWith.value === 'branch';
    this.isBranchScoped.set(isBranch);
    if (!isBranch) {
      this.form.controls.branchId.setValue('', { emitEvent: false });
    }
  }

  private onGstRateTypeChange(): void {
    this.isSlabBased.set(this.form.controls.gstRateType.value === 'slab');
  }

  protected addTaxSlab(): void {
    this.taxSlabsArray.push(createTaxSlabGroup(this.formBuilder));
  }

  protected removeTaxSlab(index: number): void {
    if (this.taxSlabsArray.length <= 1) return;
    this.taxSlabsArray.removeAt(index);
  }

  // GST rate is explicitly excluded from this gating - only the stock-planning threshold fields
  // are tied to "Stock Item".
  private applyStockPlanningFieldsEnabled(isStockItem: boolean): void {
    this.stockPlanningFieldsEnabled.set(isStockItem);
    const controls = [this.form.controls.reorderLevel, this.form.controls.minimumStockLevel, this.form.controls.maximumStockLevel];
    for (const control of controls) {
      if (isStockItem) {
        control.enable({ emitEvent: false });
      } else {
        control.setValue('', { emitEvent: false });
        control.disable({ emitEvent: false });
      }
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

  protected itemCodeError(): string | null {
    return this.fieldError(this.form.controls.itemCode, {
      required: 'Item Code is required',
      minlength: 'Item Code must be at least 2 characters long',
      pattern: 'Only uppercase letters, numbers, hyphens and underscores are allowed',
    });
  }

  protected itemNameError(): string | null {
    return this.fieldError(this.form.controls.itemName, {
      required: 'Item Name is required',
      minlength: 'Item Name must be at least 2 characters long',
      pattern: "Only letters, numbers, spaces and & . - ' / are allowed",
    });
  }

  protected displayNameError(): string | null {
    return this.fieldError(this.form.controls.displayName, { pattern: "Only letters, numbers, spaces and & . - ' / are allowed" });
  }

  protected itemTypeIdError(): string | null {
    return this.fieldError(this.form.controls.itemTypeId, { required: 'Please select an item type' });
  }

  protected baseUomIdError(): string | null {
    return this.fieldError(this.form.controls.baseUomId, { required: 'Please select a unit of measure' });
  }

  protected hsnCodeError(): string | null {
    return this.fieldError(this.form.controls.hsnCode, { pattern: 'HSN/SAC code must be exactly 4, 6 or 8 digits' });
  }

  protected gstRatePercentError(): string | null {
    const control = this.form.controls.gstRatePercent;
    if (control.hasError('server')) return control.getError('server') as string;
    if (!(control.touched || control.dirty) || !control.invalid) return null;
    return 'GST rate must be between 0 and 100';
  }

  protected taxSlabMinValueError(index: number): string | null {
    const control = this.taxSlabsArray.at(index).controls.minValue;
    if (control.hasError('server')) return control.getError('server') as string;
    if (!(control.touched || control.dirty)) return null;
    if (control.invalid) return 'Minimum value cannot be negative';
    if (!control.value) return 'Minimum value is required';
    return null;
  }

  protected taxSlabMaxValueError(index: number): string | null {
    const group = this.taxSlabsArray.at(index);
    const control = group.controls.maxValue;
    if (control.hasError('server')) return control.getError('server') as string;
    if (!(control.touched || control.dirty)) return null;
    if (control.invalid) return 'Maximum value cannot be negative';
    const min = group.controls.minValue.value;
    if (control.value && min && Number(control.value) <= Number(min)) {
      return 'Maximum value must be greater than the minimum value';
    }
    return null;
  }

  protected taxSlabGstPercentError(index: number): string | null {
    const control = this.taxSlabsArray.at(index).controls.gstPercent;
    if (control.hasError('server')) return control.getError('server') as string;
    if (!(control.touched || control.dirty)) return null;
    if (control.invalid) return 'GST percent must be between 0 and 100';
    if (!control.value) return 'GST percent is required';
    return null;
  }

  protected slabFieldsError(): string | null {
    if (!this.isSlabBased()) return null;
    if (this.taxSlabsArray.length === 0) {
      return 'At least one tax slab is required for slab-based GST';
    }
    for (const group of this.taxSlabsArray.controls) {
      const minValue = group.controls.minValue.value;
      const maxValue = group.controls.maxValue.value;
      const gstPercent = group.controls.gstPercent.value;
      if (!minValue || !gstPercent) {
        return 'Each tax slab needs a minimum value and a GST percent';
      }
      if (maxValue && Number(maxValue) <= Number(minValue)) {
        return 'Maximum value must be greater than the minimum value for each tax slab';
      }
    }
    return null;
  }

  private nonNegativeNumberError(controlName: 'reorderLevel' | 'minimumStockLevel' | 'maximumStockLevel' | 'standardPurchaseRate' | 'standardSalesRate'): string | null {
    const control = this.form.controls[controlName];
    if (!control || !(control.touched || control.dirty) || !control.invalid) return null;
    if (control.hasError('server')) return control.getError('server') as string;
    return 'This value cannot be negative';
  }

  protected reorderLevelError(): string | null {
    return this.nonNegativeNumberError('reorderLevel');
  }

  protected minimumStockLevelError(): string | null {
    return this.nonNegativeNumberError('minimumStockLevel');
  }

  protected maximumStockLevelError(): string | null {
    const ownError = this.nonNegativeNumberError('maximumStockLevel');
    if (ownError) return ownError;
    return this.stockRangeError();
  }

  protected standardPurchaseRateError(): string | null {
    return this.nonNegativeNumberError('standardPurchaseRate');
  }

  protected standardSalesRateError(): string | null {
    return this.nonNegativeNumberError('standardSalesRate');
  }

  protected stockRangeError(): string | null {
    const minControl = this.form.controls.minimumStockLevel;
    const maxControl = this.form.controls.maximumStockLevel;
    if (!maxControl.touched && !maxControl.dirty) return null;
    const min = minControl.value;
    const max = maxControl.value;
    if (!min || !max) return null;
    if (Number(max) < Number(min)) return 'Maximum stock level must be greater than or equal to the minimum stock level';
    return null;
  }

  protected async goToItemList(): Promise<void> {
    await this.router.navigate(['/dashboard/items']);
  }

  // --- "View / Add Category" popup ---

  protected openAddCategoryModal(): void {
    this.newCategoryName.set('');
    this.newCategoryParentId.set(this.form.controls.itemCategoryId.value);
    this.addCategoryError.set(null);
    this.addCategoryModalOpen.set(true);
  }

  protected closeAddCategoryModal(): void {
    this.addCategoryModalOpen.set(false);
  }

  protected async submitNewCategory(): Promise<void> {
    const organizationId = this.form.controls.organizationId.value;
    const categoryName = this.newCategoryName().trim();

    if (!organizationId) {
      this.addCategoryError.set('Please select an organization first');
      return;
    }
    if (!categoryName) {
      this.addCategoryError.set('Please enter a category name');
      return;
    }

    this.addCategorySubmitting.set(true);
    this.addCategoryError.set(null);
    try {
      const created = await this.itemService.createItemCategory({
        organizationId,
        categoryName,
        parentCategoryId: this.newCategoryParentId() || undefined,
      });
      await this.loadCategoryOptions(organizationId);
      this.form.controls.itemCategoryId.setValue(created.id);
      this.addCategoryModalOpen.set(false);
    } catch (error) {
      this.addCategoryError.set(extractApiError(error as HttpErrorResponse).message);
    } finally {
      this.addCategorySubmitting.set(false);
    }
  }

  // --- Item image upload ---

  private revokeImagePreview(): void {
    const existing = this.imagePreviewUrl();
    if (existing) {
      URL.revokeObjectURL(existing);
    }
  }

  private async loadExistingImagePreview(itemId: string): Promise<void> {
    try {
      const blob = await firstValueFrom(this.itemService.getItemImageBlob(itemId));
      this.imagePreviewUrl.set(URL.createObjectURL(blob));
    } catch {
      // Non-fatal - the "image already uploaded" note still shows without a live preview.
    }
  }

  protected onImageFileChosen(file: File): void {
    if (!ACCEPTED_ITEM_IMAGE_TYPES.includes(file.type)) {
      this.imageFileError.set('Item image must be a PNG, JPG/JPEG or WEBP image');
      return;
    }

    if (file.size > MAX_ITEM_IMAGE_SIZE_BYTES) {
      this.imageFileError.set('Item image must be at most 5 MB');
      return;
    }

    this.imageFileError.set(null);
    this.revokeImagePreview();
    this.selectedImageFile.set(file);
    this.imagePreviewUrl.set(URL.createObjectURL(file));
  }

  protected removeSelectedImage(): void {
    this.revokeImagePreview();
    this.selectedImageFile.set(null);
    this.imagePreviewUrl.set(null);
    this.imageFileError.set(null);
  }

  // --- Tabs / submit flow ---

  private buildRequest(): UpdateItemRequest {
    const value = this.form.getRawValue();

    return {
      organizationId: value.organizationId,
      branchId: value.associatedWith === 'branch' ? value.branchId || undefined : undefined,
      itemTypeId: value.itemTypeId,
      itemCategoryId: value.itemCategoryId || undefined,
      baseUomId: value.baseUomId,
      itemCode: value.itemCode,
      itemName: value.itemName,
      displayName: value.displayName || undefined,
      shortDescription: value.shortDescription || undefined,
      hsnCode: value.hsnCode || undefined,
      gstRateType: value.gstRateType,
      gstRatePercent: value.gstRateType === 'flat' && value.gstRatePercent ? Number(value.gstRatePercent) : undefined,
      taxSlabs: value.gstRateType === 'slab' ? value.taxSlabs.map(toTaxSlabRequest) : [],
      isStockItem: value.isStockItem,
      reorderLevel: value.reorderLevel ? Number(value.reorderLevel) : undefined,
      minimumStockLevel: value.minimumStockLevel ? Number(value.minimumStockLevel) : undefined,
      maximumStockLevel: value.maximumStockLevel ? Number(value.maximumStockLevel) : undefined,
      standardPurchaseRate: value.standardPurchaseRate ? Number(value.standardPurchaseRate) : undefined,
      standardSalesRate: value.standardSalesRate ? Number(value.standardSalesRate) : undefined,
      currencyCode: value.currencyCode || undefined,
      remarks: value.remarks || undefined,
      itemStatus: this.isEditMode() ? value.itemStatus : undefined,
    };
  }

  private static readonly SERVER_FIELD_MAP: Record<string, string> = {};

  private resolveControl(field: string) {
    const mapped = ItemSetupPage.SERVER_FIELD_MAP[field] ?? field;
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

    if (index === 0 && this.isBranchScoped() && !this.form.controls.branchId.value) {
      valid = false;
    }

    if (index === 2 && this.stockRangeError()) {
      this.form.controls.maximumStockLevel.markAsTouched();
      valid = false;
    }

    if (index === 2 && this.slabFieldsError()) {
      for (const group of this.taxSlabsArray.controls) {
        group.markAllAsTouched();
      }
      valid = false;
    }

    if (!valid) {
      this.focusFirstInvalidField();
      return;
    }

    if (index < this.tabs.length - 1) {
      this.activeTabIndex.set(index + 1);
    }
  }

  private formIsInvalid(): boolean {
    return (
      this.form.invalid ||
      (this.isBranchScoped() && !this.form.controls.branchId.value) ||
      !!this.stockRangeError() ||
      !!this.slabFieldsError()
    );
  }

  private firstInvalidTabIndex(): number {
    if (this.isBranchScoped() && !this.form.controls.branchId.value) return 0;
    for (let index = 0; index < TAB_FIELD_NAMES.length; index += 1) {
      const flatInvalid = TAB_FIELD_NAMES[index].some((name) => this.form.get(name)?.invalid);
      const rangeInvalid = index === 2 && !!this.stockRangeError();
      const slabInvalid = index === 2 && !!this.slabFieldsError();
      if (flatInvalid || rangeInvalid || slabInvalid) return index;
    }
    return 0;
  }

  private tabIndexForServerField(field: string): number {
    const mapped = ItemSetupPage.SERVER_FIELD_MAP[field] ?? field;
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

  protected confirmationSummary() {
    const value = this.form.getRawValue();
    const findLabel = (options: SelectOption[], optionValue: string) => options.find((option) => option.value === optionValue)?.label ?? optionValue;

    return {
      organization: findLabel(this.organizationOptions(), value.organizationId),
      associatedWith: value.associatedWith === 'branch' ? findLabel(this.branchOptions(), value.branchId) : 'Whole Organization',
      itemName: value.itemName,
      itemCode: value.itemCode,
      itemType: findLabel(this.itemTypeOptions(), value.itemTypeId),
      itemCategory: value.itemCategoryId ? findLabel(this.itemCategoryOptions(), value.itemCategoryId) : 'No category',
      baseUom: findLabel(this.uomOptions(), value.baseUomId),
      status: this.isEditMode() ? findLabel(this.statusOptions, value.itemStatus) : null,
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
      const itemId = this.editItemId();
      const saved = this.isEditMode() && itemId ? await this.itemService.updateItem(itemId, request) : await this.itemService.createItem(request);

      let imageWarning = false;
      const imageFile = this.selectedImageFile();
      if (imageFile) {
        try {
          await this.itemService.uploadItemImage(saved.id, imageFile);
        } catch {
          imageWarning = true;
        }
      }

      this.savedItemName.set(saved.itemName);
      this.imageUploadWarning.set(imageWarning);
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
    await this.router.navigate(['/dashboard/items']);
  }
}
