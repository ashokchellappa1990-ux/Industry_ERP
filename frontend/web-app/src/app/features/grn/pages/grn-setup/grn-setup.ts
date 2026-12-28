import { DatePipe, DecimalPipe } from '@angular/common';
import type { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { firstValueFrom, merge, startWith } from 'rxjs';
import { BranchService } from '../../../../core/services/branch.service';
import { GeneralSettingsService } from '../../../../core/services/general-settings.service';
import { GrnService } from '../../../../core/services/grn.service';
import { ItemService } from '../../../../core/services/item.service';
import { OrganizationService } from '../../../../core/services/organization.service';
import { PurchaseConfigService } from '../../../../core/services/purchase-config.service';
import { PurchaseInvoiceService } from '../../../../core/services/purchase-invoice.service';
import type { PurchaseInvoicePreview } from '../../../../shared/models/purchase-invoice.model';
import { SupplierPpConfigService } from '../../../../core/services/supplier-pp-config.service';
import { SupplierService } from '../../../../core/services/supplier.service';
import { TransportCompanyService } from '../../../../core/services/transport-company.service';
import { VehicleService } from '../../../../core/services/vehicle.service';
import { WarehouseService } from '../../../../core/services/warehouse.service';
import { AlertComponent } from '../../../../shared/components/alerts/alert/alert';
import { ButtonComponent } from '../../../../shared/components/buttons/button/button';
import type { SelectOption } from '../../../../shared/components/dropdowns/select/select';
import { SelectComponent } from '../../../../shared/components/dropdowns/select/select';
import { TextInputComponent } from '../../../../shared/components/inputs/text-input/text-input';
import { AppLoaderComponent } from '../../../../shared/components/loader/app-loader';
import { ModalComponent } from '../../../../shared/components/modals/modal/modal';
import { PageHeaderComponent } from '../../../../shared/components/page-header/page-header';
import type { GrnEligibleGateEntry, GrnEditDetail, GrnPaymentStatus, GrnSourceType } from '../../../../shared/models/grn.model';
import type { ItemListItem } from '../../../../shared/models/item.model';
import type { SupplierListItem } from '../../../../shared/models/supplier.model';
import type { TransportCompanyListItem } from '../../../../shared/models/transport-company.model';
import type { VehicleListItem } from '../../../../shared/models/vehicle.model';
import type { WarehouseOption } from '../../../../shared/models/warehouse.model';
import { extractApiError } from '../../../../shared/utilities/api-error.util';
import { fieldError } from '../../../../shared/utilities/form-error.util';

const PAYMENT_STATUS_TOGGLE_OPTIONS: Array<{ value: GrnPaymentStatus; label: string }> = [
  { value: 'UNPAID', label: 'Unpaid' },
  { value: 'PARTIAL', label: 'Partial' },
  { value: 'PAID', label: 'Paid' },
];

const FREIGHT_PAID_BY_OPTIONS: SelectOption[] = [
  { value: 'SUPPLIER', label: 'Supplier' },
  { value: 'SELF', label: 'Self' },
];

function toSupplierOptions(suppliers: SupplierListItem[]): SelectOption[] {
  return suppliers.map((supplier) => ({ value: supplier.id, label: `${supplier.supplierCode} - ${supplier.supplierName}` }));
}

function toWarehouseOptions(warehouses: WarehouseOption[]): SelectOption[] {
  return warehouses.map((warehouse) => ({ value: warehouse.id, label: `${warehouse.warehouseCode} - ${warehouse.warehouseName}` }));
}

function toVehicleOptions(vehicles: VehicleListItem[]): SelectOption[] {
  return vehicles.map((vehicle) => ({ value: vehicle.id, label: vehicle.vehicleNo }));
}

function toTransportCompanyOptions(companies: TransportCompanyListItem[]): SelectOption[] {
  return companies.map((company) => ({ value: company.id, label: `${company.transportCompanyCode} - ${company.transportCompanyName}` }));
}

function toItemOptions(items: ItemListItem[]): SelectOption[] {
  return items.map((item) => ({ value: item.id, label: `${item.itemCode} - ${item.itemName}` }));
}

const DECIMAL_CHAR_PATTERN = /[0-9.]/;
const INTEGER_CHAR_PATTERN = /[0-9]/;

function todayDateValue(): string {
  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

@Component({
  selector: 'app-grn-setup-page',
  imports: [ReactiveFormsModule, DatePipe, DecimalPipe, AlertComponent, ButtonComponent, SelectComponent, TextInputComponent, PageHeaderComponent, ModalComponent, AppLoaderComponent],
  templateUrl: './grn-setup.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class GrnSetupPage {
  private readonly formBuilder = inject(FormBuilder);
  private readonly organizationService = inject(OrganizationService);
  private readonly branchService = inject(BranchService);
  private readonly warehouseService = inject(WarehouseService);
  private readonly supplierService = inject(SupplierService);
  private readonly vehicleService = inject(VehicleService);
  private readonly transportCompanyService = inject(TransportCompanyService);
  private readonly itemService = inject(ItemService);
  private readonly grnService = inject(GrnService);
  private readonly supplierPpConfigService = inject(SupplierPpConfigService);
  private readonly purchaseConfigService = inject(PurchaseConfigService);
  private readonly purchaseInvoiceService = inject(PurchaseInvoiceService);
  private readonly generalSettingsService = inject(GeneralSettingsService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);

  protected readonly fieldError = fieldError;
  protected readonly decimalCharPattern = DECIMAL_CHAR_PATTERN;
  protected readonly integerCharPattern = INTEGER_CHAR_PATTERN;
  protected readonly paymentStatusToggleOptions = PAYMENT_STATUS_TOGGLE_OPTIONS;
  protected readonly freightPaidByOptions = FREIGHT_PAID_BY_OPTIONS;

  private readonly destroyRef = inject(DestroyRef);

  protected readonly organizationId = signal('');
  protected readonly organizationLabel = signal('');
  protected readonly branchId = signal('');
  protected readonly branchLabel = signal('');

  protected readonly sourceType = signal<GrnSourceType>('MANUAL');
  protected readonly isGateEntrySourced = computed(() => this.sourceType() === 'GATE_ENTRY');

  protected readonly form = this.formBuilder.nonNullable.group({
    gateEntryId: [''],
    supplierId: ['', [Validators.required]],
    warehouseId: ['', [Validators.required]],
    grnDate: [todayDateValue(), [Validators.required]],
    supplierInvoiceNo: ['', [Validators.maxLength(60)]],
    supplierInvoiceDate: [''],
    supplierPoNo: ['', [Validators.maxLength(60)]],
    supplierInvoiceValue: [''],
    vehicleId: [''],
    transportCompanyId: [''],
    lrDocketNo: ['', [Validators.maxLength(60)]],
    ewayBillNo: ['', [Validators.maxLength(30)]],
    freightAmount: [''],
    freightPaidBy: [''],
    transitPassRefNo: ['', [Validators.maxLength(60)]],
    transitPassQty: [''],
    transitPassValue: [''],
    paymentStatus: ['UNPAID'],
    amountPaid: [''],
    paymentMode: ['', [Validators.maxLength(30)]],
    paymentReference: ['', [Validators.maxLength(60)]],
    paymentDate: [''],
    paymentTerms: ['', [Validators.maxLength(100)]],
    creditDays: [''],
    paymentDueDate: [''],
    otherCharges: [''],
    roundOff: [''],
    notes: ['', [Validators.maxLength(1000)]],
  });

  protected readonly itemRows = this.formBuilder.array([this.createItemRow()]);

  private createItemRow() {
    const row = this.formBuilder.nonNullable.group({
      itemId: ['', [Validators.required]],
      quantity: ['', [Validators.required]],
      purchaseRate: ['', [Validators.required]],
      taxPercent: [''],
    });

    row.controls.itemId.valueChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((itemId) => {
      if (this.isGateEntrySourced() || row.controls.taxPercent.value) return;
      const item = this.items().find((candidate) => candidate.id === itemId);
      if (item?.gstRatePercent != null) row.controls.taxPercent.setValue(item.gstRatePercent, { emitEvent: false });
    });

    row.controls.itemId.valueChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => {
      if (this.isGateEntrySourced()) return;
      void this.refreshPurchaseRate(row);
    });

    return row;
  }

  /** The PP rate is a convenience auto-fill from the Supplier PP Config master (resolved by
   * supplier + item + the GRN date, per AGENTS.md rule 1 - the "which rate applies" lookup stays
   * server-side), left editable afterwards rather than locked, same as Vehicle Type/Transport
   * Company auto-fills elsewhere in this app. Supplier PP Config itself stores a per-Kg rate (its
   * own screen is unchanged), but this GRN screen's Rate (PP) is per-Ton - convert before filling. */
  private async refreshPurchaseRate(row: ReturnType<typeof this.createItemRow>): Promise<void> {
    const organizationId = this.organizationId();
    const supplierId = this.isGateEntrySourced() ? this.selectedGateEntry()?.supplierId : this.form.controls.supplierId.value;
    const itemId = row.controls.itemId.value;
    const asOfDate = this.form.controls.grnDate.value;
    if (!organizationId || !supplierId || !itemId || !asOfDate) return;

    try {
      const rate = await firstValueFrom(this.supplierPpConfigService.getApplicableRate(organizationId, supplierId, itemId, asOfDate));
      // Not emitEvent:false - billPreview's Tax/Gross Value preview depends on itemRows.valueChanges
      // (via billPreviewTrigger) to recompute; suppressing it here would leave Tax/Gross Value
      // showing a stale 0.00 even though the Rate (PP) input itself displays the new value.
      if (rate) row.controls.purchaseRate.setValue(String(Number(rate.ppRate) * 1000));
    } catch {
      // Convenience auto-fill only - leave the field for manual entry if the lookup fails.
    }
  }

  protected addItemRow(): void {
    this.itemRows.push(this.createItemRow());
  }

  protected removeItemRow(index: number): void {
    if (this.itemRows.length <= 1) return;
    this.itemRows.removeAt(index);
  }

  protected readonly suppliers = signal<SupplierListItem[]>([]);
  protected readonly warehouses = signal<WarehouseOption[]>([]);
  protected readonly vehicles = signal<VehicleListItem[]>([]);
  protected readonly transportCompanies = signal<TransportCompanyListItem[]>([]);
  protected readonly items = signal<ItemListItem[]>([]);
  protected readonly eligibleGateEntries = signal<GrnEligibleGateEntry[]>([]);
  protected readonly selectedGateEntry = signal<GrnEligibleGateEntry | null>(null);

  // Monetary figures are formatted to the organization's own General Settings decimal places
  // (falls back to 2 if settings can't be loaded); quantities always show 3 decimals regardless.
  protected readonly valueDecimalPlaces = signal(2);
  protected readonly valueDecimalFormat = computed(() => `1.${this.valueDecimalPlaces()}-${this.valueDecimalPlaces()}`);
  protected readonly qtyDecimalFormat = '1.3-3';
  // The organization's own General Settings currency symbol (falls back to the Rupee sign if
  // settings can't be loaded) - shown next to every monetary field/column on this page instead of
  // a hardcoded symbol, per AGENTS.md rule 11 (no module should assume one currency).
  protected readonly currencySymbol = signal('₹');

  // Transit Pass's enable flag and per-kg rate come from the organization's own Purchase Config
  // (see PurchaseConfigService) - not hardcoded here, per AGENTS.md rule 1.
  protected readonly transitPassEnabled = signal(true);
  protected readonly transitPassRatePerKg = signal(0);

  private readonly transitPassQtyValue = toSignal(this.form.controls.transitPassQty.valueChanges, { initialValue: this.form.controls.transitPassQty.value });

  /** Shown inline next to the Transit Pass Value label (e.g. "Rate: ₹154/Kg") - just the rate,
   * so the field's own row stays the same height as its Ref No/Qty siblings. */
  protected readonly transitPassRateLabelSuffix = computed(() => {
    const rate = this.transitPassRatePerKg();
    return rate ? `Rate: ${this.currencySymbol()}${rate}/Kg` : '';
  });

  /** Shown below the Transit Pass Value input once a qty has been entered - the full calculation
   * behind the auto-filled value, a non-authoritative client-side preview only (the server
   * recalculates and stores the real figures on save, same as billPreview above), so the user can
   * see where the number in the field came from instead of just a bare total. */
  protected readonly transitPassCalculationHint = computed(() => {
    const rate = this.transitPassRatePerKg();
    const qtyTons = Number(this.transitPassQtyValue() || 0);
    if (!rate || !qtyTons) return null;
    const total = qtyTons * 1000 * rate;
    return `${this.currencySymbol()}${rate}/Kg × ${qtyTons} Ton × 1000 = ${this.currencySymbol()}${total.toFixed(this.valueDecimalPlaces())}`;
  });

  protected readonly gateEntryQuantityTons = computed(() => {
    const entry = this.selectedGateEntry();
    const kg = entry?.netWeightAsPerBill ?? entry?.netWeight ?? entry?.grossWeight;
    return kg != null ? kg / 1000 : null;
  });

  // The item Qty is the supplier's weighment slip figure, not the weighbridge's second weighment -
  // shown alongside it below the items table only as a reconciliation reference for the user.
  protected readonly weightSlipVsWeighbridgeDifference = computed(() => {
    const entry = this.selectedGateEntry();
    if (entry?.netWeightAsPerBill == null || entry?.netWeight == null) return null;
    return entry.netWeightAsPerBill - entry.netWeight;
  });

  protected readonly supplierOptions = computed<SelectOption[]>(() => toSupplierOptions(this.suppliers()));
  protected readonly warehouseOptions = computed<SelectOption[]>(() => toWarehouseOptions(this.warehouses()));
  protected readonly vehicleOptions = computed<SelectOption[]>(() => toVehicleOptions(this.vehicles()));
  protected readonly transportCompanyOptions = computed<SelectOption[]>(() => toTransportCompanyOptions(this.transportCompanies()));
  protected readonly itemOptions = computed<SelectOption[]>(() => toItemOptions(this.items()));

  protected readonly isSubmitting = signal(false);
  protected readonly serverError = signal<string | null>(null);
  protected readonly confirmationOpen = signal(false);
  protected readonly savedSuccessfully = signal(false);
  protected readonly savedGrnNo = signal<string | null>(null);
  protected readonly savedGrnId = signal<string | null>(null);

  protected readonly postInvoiceConfirmOpen = signal(false);
  protected readonly postInvoiceSubmitting = signal(false);
  protected readonly postInvoiceError = signal<string | null>(null);
  protected readonly postInvoicePreview = signal<PurchaseInvoicePreview | null>(null);
  protected readonly postInvoicePreviewLoading = signal(false);
  protected readonly postInvoiceSuccessOpen = signal(false);
  protected readonly postedPurchaseInvoiceNo = signal<string | null>(null);

  protected readonly isEditMode = signal(false);
  protected readonly loadingEditDetail = signal(true);
  protected readonly editGrnId = signal<string | null>(null);
  protected readonly readOnlyBecauseNotDraft = signal(false);

  protected readonly pageTitle = computed(() => (this.isEditMode() ? 'Edit Goods Receipt Note' : 'New Goods Receipt Note'));
  protected readonly submitButtonLabel = computed(() => (this.isEditMode() ? 'Review & Save Changes' : 'Review & Create GRN'));

  constructor() {
    this.form.controls.vehicleId.valueChanges.pipe(takeUntilDestroyed()).subscribe((vehicleId) => this.onVehicleChange(vehicleId));
    this.form.controls.gateEntryId.valueChanges.pipe(takeUntilDestroyed()).subscribe((gateEntryId) => this.onGateEntryChange(gateEntryId));

    this.form.controls.supplierId.valueChanges.pipe(takeUntilDestroyed()).subscribe(() => {
      if (this.isGateEntrySourced()) return;
      for (const row of this.itemRows.controls) void this.refreshPurchaseRate(row);
    });
    this.form.controls.grnDate.valueChanges.pipe(takeUntilDestroyed()).subscribe(() => {
      for (const row of this.itemRows.controls) void this.refreshPurchaseRate(row);
    });

    // Transit Pass Qty is entered in Tons but the configured rate is per Kg (same convention as
    // the main item's own Qty (Net Weight) - Kgs/Tons column) - convert before multiplying. A
    // convenience auto-fill only, left editable afterwards, same as Rate (PP) above.
    this.form.controls.transitPassQty.valueChanges.pipe(takeUntilDestroyed()).subscribe((qtyTons) => {
      const qtyKg = Number(qtyTons || 0) * 1000;
      const rate = this.transitPassRatePerKg();
      if (!qtyKg || !rate) return;
      this.form.controls.transitPassValue.setValue((qtyKg * rate).toFixed(this.valueDecimalPlaces()));
    });

    const routeGrnId = this.route.snapshot.paramMap.get('grnId');
    if (routeGrnId) {
      this.isEditMode.set(true);
      this.editGrnId.set(routeGrnId);
      void this.initializeEditMode(routeGrnId);
      return;
    }

    // "New GRN" (sourceType=MANUAL) and "Continue" on a pending gate entry (sourceType=GATE_ENTRY&gateEntryId=...)
    // both resolve to this same route path, so Angular's DefaultRouteReuseStrategy reuses this component
    // instance across the two navigations - react to query param changes instead of reading them once,
    // so navigating from one straight into the other always re-initializes correctly.
    this.route.queryParamMap.pipe(takeUntilDestroyed()).subscribe((queryParamMap) => {
      this.resetCreateModeState();
      this.sourceType.set(queryParamMap.get('sourceType') === 'GATE_ENTRY' ? 'GATE_ENTRY' : 'MANUAL');
      this.applySourceTypeValidators();
      void this.initializeCreateMode(queryParamMap.get('gateEntryId'));
    });
  }

  private resetCreateModeState(): void {
    this.loadingEditDetail.set(true);
    this.serverError.set(null);
    this.selectedGateEntry.set(null);
    this.eligibleGateEntries.set([]);
    this.form.reset();
    this.itemRows.clear();
    this.itemRows.push(this.createItemRow());
  }

  private onVehicleChange(vehicleId: string): void {
    const vehicle = this.vehicles().find((candidate) => candidate.id === vehicleId);
    if (vehicle?.transportCompanyId) this.form.controls.transportCompanyId.setValue(vehicle.transportCompanyId, { emitEvent: false });

    if (vehicle?.ownerType === 'Own') {
      this.form.controls.freightAmount.setValue('', { emitEvent: false });
      this.form.controls.freightPaidBy.setValue('', { emitEvent: false });
      this.form.controls.freightAmount.disable({ emitEvent: false });
      this.form.controls.freightPaidBy.disable({ emitEvent: false });
    } else {
      this.form.controls.freightAmount.enable({ emitEvent: false });
      this.form.controls.freightPaidBy.enable({ emitEvent: false });
    }
  }

  protected isOwnVehicleSelected(): boolean {
    const vehicle = this.vehicles().find((candidate) => candidate.id === this.form.controls.vehicleId.value);
    return vehicle?.ownerType === 'Own';
  }

  protected setPaymentStatus(status: GrnPaymentStatus): void {
    if (this.form.controls.paymentStatus.disabled) return;
    this.form.controls.paymentStatus.setValue(status);
  }

  protected isPaymentStatus(status: GrnPaymentStatus): boolean {
    return this.form.controls.paymentStatus.value === status;
  }

  protected showPaymentDetailFields(): boolean {
    return this.form.controls.paymentStatus.value !== 'UNPAID';
  }

  private readonly billPreviewTrigger = toSignal(
    merge(
      this.itemRows.valueChanges,
      this.form.controls.freightAmount.valueChanges,
      this.form.controls.otherCharges.valueChanges,
      this.form.controls.roundOff.valueChanges,
      this.form.controls.paymentStatus.valueChanges,
      this.form.controls.amountPaid.valueChanges,
      this.form.controls.vehicleId.valueChanges,
    ).pipe(startWith(null)),
    { initialValue: null },
  );

  /** A non-authoritative, client-side-computed preview only - the server recalculates and stores
   * the real subtotal/tax/grand total/balance on save (see GrnService), per AGENTS.md rule 1. */
  protected readonly billPreview = computed(() => {
    this.billPreviewTrigger();
    this.selectedGateEntry();
    this.items();

    let subtotal = 0;
    let tax = 0;

    if (this.isGateEntrySourced()) {
      const entry = this.selectedGateEntry();
      const row = this.itemRows.at(0).getRawValue();
      const qty = Number(entry?.netWeightAsPerBill ?? entry?.netWeight ?? entry?.grossWeight ?? 0);
      const rate = Number(row.purchaseRate || 0);
      const taxPercent = Number(entry?.itemGstRatePercent ?? 0);
      // qty is in Kg; Rate (PP) is a per-Ton rate.
      const lineAmount = (qty / 1000) * rate;
      subtotal += lineAmount;
      tax += (lineAmount * taxPercent) / 100;
    } else {
      for (const row of this.itemRows.controls) {
        const rowValue = row.getRawValue();
        const qty = Number(rowValue.quantity || 0);
        const rate = Number(rowValue.purchaseRate || 0);
        const item = this.items().find((candidate) => candidate.id === rowValue.itemId);
        const taxPercent = rowValue.taxPercent ? Number(rowValue.taxPercent) : Number(item?.gstRatePercent ?? 0);
        const lineAmount = (qty / 1000) * rate;
        subtotal += lineAmount;
        tax += (lineAmount * taxPercent) / 100;
      }
    }

    const freight = this.isOwnVehicleSelected() ? 0 : Number(this.form.controls.freightAmount.value || 0);
    const otherCharges = Number(this.form.controls.otherCharges.value || 0);
    const roundOff = Number(this.form.controls.roundOff.value || 0);
    const grandTotal = subtotal + tax + freight + otherCharges + roundOff;

    const amountPaid = this.form.controls.paymentStatus.value === 'UNPAID' ? 0 : Number(this.form.controls.amountPaid.value || 0);
    const balancePayable = grandTotal - amountPaid;

    return { subtotal, tax, freight, otherCharges, roundOff, grandTotal, amountPaid, balancePayable };
  });

  /** Per-line tax/gross value for the manual item table - same estimate logic as billPreview,
   * applied to a single row rather than summed across all of them. */
  protected lineTaxValue(index: number): number {
    const row = this.itemRows.at(index)?.getRawValue();
    if (!row) return 0;
    const item = this.items().find((candidate) => candidate.id === row.itemId);
    const qty = Number(row.quantity || 0);
    const rate = Number(row.purchaseRate || 0);
    const taxPercent = row.taxPercent ? Number(row.taxPercent) : Number(item?.gstRatePercent ?? 0);
    // qty is in Kg; Rate (PP) is a per-Ton rate.
    return ((qty / 1000) * rate * taxPercent) / 100;
  }

  protected lineGrossValue(index: number): number {
    const row = this.itemRows.at(index)?.getRawValue();
    if (!row) return 0;
    const qty = Number(row.quantity || 0);
    const rate = Number(row.purchaseRate || 0);
    return (qty / 1000) * rate + this.lineTaxValue(index);
  }

  private onGateEntryChange(gateEntryId: string): void {
    const entry = this.eligibleGateEntries().find((candidate) => candidate.id === gateEntryId);
    this.selectedGateEntry.set(entry ?? null);
    if (!entry) return;

    const row = this.itemRows.at(0);
    row.controls.itemId.setValue(entry.itemId ?? '', { emitEvent: false });
    row.controls.quantity.setValue(String(entry.netWeightAsPerBill ?? entry.netWeight ?? entry.grossWeight ?? ''), { emitEvent: false });
    row.controls.taxPercent.setValue(entry.itemGstRatePercent != null ? String(entry.itemGstRatePercent) : '', { emitEvent: false });

    // The weighment's storage location is branch-scoped and only optionally belongs to a
    // warehouse (storage_locations.warehouse_id is nullable by design) - record it when present,
    // otherwise leave it unset rather than asking the user to pick one.
    this.form.controls.warehouseId.setValue(entry.warehouseId ?? '', { emitEvent: false });

    void this.refreshPurchaseRate(row);
  }

  /** Supplier and warehouse are only asked of the user for a manual GRN - a gate-entry-sourced one
   * derives its supplier from the gate entry and its warehouse (if any) from the weighment. */
  private applySourceTypeValidators(): void {
    const validators = this.isGateEntrySourced() ? [] : [Validators.required];
    this.form.controls.supplierId.setValidators(validators);
    this.form.controls.warehouseId.setValidators(validators);
    this.form.controls.supplierId.updateValueAndValidity({ emitEvent: false });
    this.form.controls.warehouseId.updateValueAndValidity({ emitEvent: false });
  }

  private async initializeCreateMode(queryGateEntryId: string | null): Promise<void> {
    try {
      const organization = await firstValueFrom(this.organizationService.getCurrentOrganization());
      if (!organization) {
        this.serverError.set('No organization was found for your account. Please complete Organization Setup first.');
        return;
      }

      this.organizationId.set(organization.id);
      this.organizationLabel.set(`${organization.organizationName} (${organization.organizationCode})`);

      const branches = await firstValueFrom(this.branchService.listParentBranchOptions(organization.id));
      const defaultBranch = branches[0];
      if (!defaultBranch) {
        this.serverError.set('No branch was found for your organization. Please set up a branch first.');
        return;
      }

      this.branchId.set(defaultBranch.id);
      this.branchLabel.set(`${defaultBranch.branchCode} - ${defaultBranch.branchName}`);

      await this.loadDependentOptions(organization.id, defaultBranch.id);

      if (queryGateEntryId && this.isGateEntrySourced()) {
        this.form.controls.gateEntryId.setValue(queryGateEntryId);
      }
    } catch (error) {
      this.serverError.set(extractApiError(error as HttpErrorResponse).message);
    } finally {
      this.loadingEditDetail.set(false);
    }
  }

  private async initializeEditMode(grnId: string): Promise<void> {
    try {
      const detail = await firstValueFrom(this.grnService.getGrnForEdit(grnId));
      if (!detail) {
        this.serverError.set('No goods receipt note was found to edit.');
        return;
      }
      await this.applyEditDetail(detail);
    } catch (error) {
      this.serverError.set(extractApiError(error as HttpErrorResponse).message);
    } finally {
      this.loadingEditDetail.set(false);
    }
  }

  private async applyEditDetail(detail: GrnEditDetail): Promise<void> {
    this.sourceType.set(detail.sourceType);
    this.applySourceTypeValidators();
    this.organizationId.set(detail.organizationId);
    this.branchId.set(detail.branchId);
    this.readOnlyBecauseNotDraft.set(detail.grnStatus !== 'DRAFT');

    this.form.patchValue(
      {
        gateEntryId: detail.gateEntryId ?? '',
        supplierId: detail.supplierId,
        warehouseId: detail.warehouseId ?? '',
        grnDate: detail.grnDate.slice(0, 10),
        supplierInvoiceNo: detail.supplierInvoiceNo ?? '',
        supplierInvoiceDate: detail.supplierInvoiceDate ?? '',
        supplierPoNo: detail.supplierPoNo ?? '',
        supplierInvoiceValue: detail.supplierInvoiceValue !== null ? String(detail.supplierInvoiceValue) : '',
        vehicleId: detail.vehicleId ?? '',
        transportCompanyId: detail.transportCompanyId ?? '',
        lrDocketNo: detail.lrDocketNo ?? '',
        ewayBillNo: detail.ewayBillNo ?? '',
        freightAmount: detail.freightAmount ? String(detail.freightAmount) : '',
        freightPaidBy: detail.freightPaidBy ?? '',
        transitPassRefNo: detail.transitPassRefNo ?? '',
        transitPassQty: detail.transitPassQty !== null ? String(detail.transitPassQty) : '',
        transitPassValue: detail.transitPassValue !== null ? String(detail.transitPassValue) : '',
        paymentStatus: detail.paymentStatus,
        amountPaid: detail.amountPaid ? String(detail.amountPaid) : '',
        paymentMode: detail.paymentMode ?? '',
        paymentReference: detail.paymentReference ?? '',
        paymentDate: detail.paymentDate ?? '',
        paymentTerms: detail.paymentTerms ?? '',
        creditDays: detail.creditDays !== null ? String(detail.creditDays) : '',
        paymentDueDate: detail.paymentDueDate ?? '',
        otherCharges: detail.otherCharges ? String(detail.otherCharges) : '',
        roundOff: detail.roundOff ? String(detail.roundOff) : '',
        notes: detail.notes ?? '',
      },
      { emitEvent: false },
    );

    this.itemRows.clear();
    for (const line of detail.items) {
      const row = this.createItemRow();
      row.patchValue({
        itemId: line.itemId,
        quantity: String(line.quantity),
        purchaseRate: String(line.purchaseRate),
        taxPercent: String(line.taxPercent),
      });
      this.itemRows.push(row);
    }

    const organization = await firstValueFrom(this.organizationService.getCurrentOrganization());
    this.organizationLabel.set(organization ? `${organization.organizationName} (${organization.organizationCode})` : detail.organizationId);

    const branches = await firstValueFrom(this.branchService.listParentBranchOptions(detail.organizationId));
    const branch = branches.find((candidate) => candidate.id === detail.branchId);
    this.branchLabel.set(branch ? `${branch.branchCode} - ${branch.branchName}` : detail.branchId);

    await this.loadDependentOptions(detail.organizationId, detail.branchId);

    if (this.readOnlyBecauseNotDraft()) {
      this.form.disable({ emitEvent: false });
      this.itemRows.disable({ emitEvent: false });
    }
  }

  private async loadDependentOptions(organizationId: string, branchId: string): Promise<void> {
    try {
      const settings = await firstValueFrom(this.generalSettingsService.getSettings(organizationId));
      this.valueDecimalPlaces.set(settings.valueDecimalPlaces);
      this.currencySymbol.set(settings.currencySymbol ?? '₹');
    } catch {
      this.valueDecimalPlaces.set(2);
      this.currencySymbol.set('₹');
    }

    try {
      const purchaseConfig = await firstValueFrom(this.purchaseConfigService.getConfig(organizationId));
      this.transitPassEnabled.set(purchaseConfig.enableTransitPass);
      this.transitPassRatePerKg.set(Number(purchaseConfig.transitPassRatePerKg));
    } catch {
      this.transitPassEnabled.set(true);
      this.transitPassRatePerKg.set(0);
    }

    const warehouses = await firstValueFrom(this.warehouseService.listActiveByBranch(branchId));
    this.warehouses.set(warehouses);

    const items = await firstValueFrom(
      this.itemService.listItems({ filters: { organizationId, itemStatus: 'active' }, sortColumn: 'itemName', sortDirection: 'asc', page: 1, pageSize: 100 }),
    );
    this.items.set(items.items);

    if (this.isGateEntrySourced()) {
      const eligible = await firstValueFrom(this.grnService.listEligibleGateEntries({ sortColumn: 'entryDateTime', sortDirection: 'desc', page: 1, pageSize: 100 }));
      this.eligibleGateEntries.set(eligible.items);
      const gateEntryId = this.form.controls.gateEntryId.value;
      if (gateEntryId) this.selectedGateEntry.set(eligible.items.find((entry) => entry.id === gateEntryId) ?? null);
      return;
    }

    const suppliers = await firstValueFrom(
      this.supplierService.listSuppliers({ filters: { organizationId, supplierStatus: 'active' }, sortColumn: 'supplierName', sortDirection: 'asc', page: 1, pageSize: 100 }),
    );
    this.suppliers.set(suppliers.items);

    const vehicles = await firstValueFrom(
      this.vehicleService.listVehicles({ filters: { organizationId, vehicleStatus: 'active' }, sortColumn: 'vehicleNo', sortDirection: 'asc', page: 1, pageSize: 100 }),
    );
    this.vehicles.set(vehicles.items);

    const transportCompanies = await firstValueFrom(this.transportCompanyService.listOptions(organizationId));
    this.transportCompanies.set(transportCompanies);
  }

  protected async goToGrnList(): Promise<void> {
    await this.router.navigate(['/dashboard/grns']);
  }

  private formIsInvalid(): boolean {
    if (this.form.invalid) return true;
    if (this.isGateEntrySourced() && !this.form.controls.gateEntryId.value) return true;
    if (this.itemRows.invalid) return true;
    return false;
  }

  private focusFirstInvalidField(): void {
    setTimeout(() => {
      const firstInvalid = document.querySelector('.is-invalid') as HTMLElement | null;
      firstInvalid?.focus();
    });
  }

  protected openConfirmation(): void {
    this.serverError.set(null);

    if (this.formIsInvalid()) {
      this.form.markAllAsTouched();
      this.itemRows.markAllAsTouched();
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

  private buildRequest() {
    const value = this.form.getRawValue();
    const isGateEntry = this.isGateEntrySourced();
    const entry = this.selectedGateEntry();

    const items = isGateEntry
      ? [
          {
            itemId: entry?.itemId ?? '',
            quantity: Number(entry?.netWeightAsPerBill ?? entry?.netWeight ?? entry?.grossWeight ?? 0),
            purchaseRate: Number(this.itemRows.at(0).getRawValue().purchaseRate),
          },
        ]
      : this.itemRows.controls.map((row) => {
          const rowValue = row.getRawValue();
          return {
            itemId: rowValue.itemId,
            quantity: Number(rowValue.quantity),
            purchaseRate: Number(rowValue.purchaseRate),
            taxPercent: rowValue.taxPercent ? Number(rowValue.taxPercent) : undefined,
          };
        });

    return {
      organizationId: this.organizationId(),
      branchId: this.branchId(),
      sourceType: this.sourceType(),
      gateEntryId: isGateEntry ? value.gateEntryId || undefined : undefined,
      supplierId: isGateEntry ? (entry?.supplierId ?? '') : value.supplierId,
      warehouseId: value.warehouseId || undefined,
      grnDate: value.grnDate ? new Date(`${value.grnDate}T00:00:00`).toISOString() : undefined,
      supplierInvoiceNo: value.supplierInvoiceNo || undefined,
      supplierInvoiceDate: value.supplierInvoiceDate || undefined,
      supplierPoNo: value.supplierPoNo || undefined,
      supplierInvoiceValue: value.supplierInvoiceValue ? Number(value.supplierInvoiceValue) : undefined,
      vehicleId: !isGateEntry && value.vehicleId ? value.vehicleId : undefined,
      transportCompanyId: !isGateEntry && value.transportCompanyId ? value.transportCompanyId : undefined,
      lrDocketNo: value.lrDocketNo || undefined,
      ewayBillNo: value.ewayBillNo || undefined,
      freightAmount: value.freightAmount ? Number(value.freightAmount) : undefined,
      freightPaidBy: (value.freightPaidBy || undefined) as 'SUPPLIER' | 'SELF' | undefined,
      transitPassRefNo: value.transitPassRefNo || undefined,
      transitPassQty: value.transitPassQty ? Number(value.transitPassQty) : undefined,
      transitPassValue: value.transitPassValue ? Number(value.transitPassValue) : undefined,
      paymentStatus: (value.paymentStatus || undefined) as 'UNPAID' | 'PARTIAL' | 'PAID' | undefined,
      amountPaid: value.amountPaid ? Number(value.amountPaid) : undefined,
      paymentMode: value.paymentMode || undefined,
      paymentReference: value.paymentReference || undefined,
      paymentDate: value.paymentDate || undefined,
      paymentTerms: value.paymentTerms || undefined,
      creditDays: value.creditDays ? Number(value.creditDays) : undefined,
      paymentDueDate: value.paymentDueDate || undefined,
      otherCharges: value.otherCharges ? Number(value.otherCharges) : undefined,
      roundOff: value.roundOff ? Number(value.roundOff) : undefined,
      notes: value.notes || undefined,
      items,
    };
  }

  protected async onSubmit(): Promise<void> {
    this.serverError.set(null);

    if (this.formIsInvalid()) {
      this.confirmationOpen.set(false);
      this.form.markAllAsTouched();
      this.focusFirstInvalidField();
      return;
    }

    this.isSubmitting.set(true);

    try {
      const request = this.buildRequest();
      const grnId = this.editGrnId();
      const saved = this.isEditMode() && grnId ? await this.grnService.updateGrn(grnId, request) : await this.grnService.createGrn(request);

      this.savedGrnNo.set(saved.grnNo);
      this.savedGrnId.set(saved.id);
      this.savedSuccessfully.set(true);
    } catch (error) {
      this.confirmationOpen.set(false);
      const details = extractApiError(error as HttpErrorResponse);
      this.serverError.set(details.message);

      for (const fieldErr of details.fieldErrors) {
        const control = this.form.get(fieldErr.field);
        if (control) {
          control.setErrors({ server: fieldErr.message });
          control.markAsTouched();
        }
      }
      this.focusFirstInvalidField();
    } finally {
      this.isSubmitting.set(false);
    }
  }

  protected async goToListAfterSave(): Promise<void> {
    await this.router.navigate(['/dashboard/grns']);
  }

  protected async goToViewAfterSave(): Promise<void> {
    const grnId = this.savedGrnId();
    if (grnId) await this.router.navigate(['/dashboard/grns', grnId, 'view']);
  }

  protected openPostInvoiceConfirmation(): void {
    const grnId = this.savedGrnId();
    const organizationId = this.organizationId();
    if (!grnId || !organizationId) return;

    this.postInvoiceError.set(null);
    this.postInvoicePreview.set(null);
    this.postInvoiceConfirmOpen.set(true);
    this.postInvoicePreviewLoading.set(true);

    this.purchaseInvoiceService
      .preview(organizationId, grnId)
      .then((preview) => this.postInvoicePreview.set(preview))
      .catch((error: HttpErrorResponse) => this.postInvoiceError.set(extractApiError(error).message))
      .finally(() => this.postInvoicePreviewLoading.set(false));
  }

  protected closePostInvoiceConfirmation(): void {
    this.postInvoiceConfirmOpen.set(false);
  }

  protected async confirmPostInvoice(): Promise<void> {
    const grnId = this.savedGrnId();
    const organizationId = this.organizationId();
    if (!grnId || !organizationId) return;

    this.postInvoiceSubmitting.set(true);
    this.postInvoiceError.set(null);

    try {
      const purchaseInvoice = await this.purchaseInvoiceService.post(organizationId, grnId);
      this.postedPurchaseInvoiceNo.set(purchaseInvoice.purchaseInvoiceNo);
      this.postInvoiceConfirmOpen.set(false);
      this.postInvoiceSuccessOpen.set(true);
    } catch (error) {
      this.postInvoiceError.set(extractApiError(error as HttpErrorResponse).message);
    } finally {
      this.postInvoiceSubmitting.set(false);
    }
  }

  protected closePostInvoiceSuccess(): void {
    this.postInvoiceSuccessOpen.set(false);
  }

  protected async goToViewAfterPostingInvoice(): Promise<void> {
    this.postInvoiceSuccessOpen.set(false);
    const grnId = this.savedGrnId();
    if (grnId) await this.router.navigate(['/dashboard/grns', grnId, 'view']);
  }

  protected async goToListAfterPostingInvoice(): Promise<void> {
    this.postInvoiceSuccessOpen.set(false);
    await this.router.navigate(['/dashboard/grns']);
  }
}
