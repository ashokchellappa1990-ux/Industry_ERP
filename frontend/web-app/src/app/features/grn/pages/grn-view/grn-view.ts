import { DatePipe, DecimalPipe } from '@angular/common';
import type { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router } from '@angular/router';
import { GrnService } from '../../../../core/services/grn.service';
import { PermissionService } from '../../../../core/services/permission.service';
import { PurchaseInvoiceService } from '../../../../core/services/purchase-invoice.service';
import { AlertComponent } from '../../../../shared/components/alerts/alert/alert';
import { ButtonComponent } from '../../../../shared/components/buttons/button/button';
import { AppLoaderComponent } from '../../../../shared/components/loader/app-loader';
import { ModalComponent } from '../../../../shared/components/modals/modal/modal';
import { PageHeaderComponent } from '../../../../shared/components/page-header/page-header';
import { GRN_STATUS_LABELS } from '../../../../shared/models/grn.model';
import type { GrnStatus, GrnViewDetail } from '../../../../shared/models/grn.model';
import type { PurchaseInvoicePreview, PurchaseInvoiceSummary } from '../../../../shared/models/purchase-invoice.model';
import { extractApiError } from '../../../../shared/utilities/api-error.util';

type GrnViewTab = 'grn' | 'purchaseInvoice';

@Component({
  selector: 'app-grn-view-page',
  imports: [DatePipe, DecimalPipe, AlertComponent, ButtonComponent, PageHeaderComponent, AppLoaderComponent, ModalComponent],
  templateUrl: './grn-view.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class GrnViewPage {
  private readonly grnService = inject(GrnService);
  private readonly permissionService = inject(PermissionService);
  private readonly purchaseInvoiceService = inject(PurchaseInvoiceService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly detail = signal<GrnViewDetail | null>(null);
  protected readonly loading = signal(true);
  protected readonly loadError = signal<string | null>(null);
  protected readonly canEdit = computed(() => this.permissionService.can('GOODS_RECEIPT_NOTE', 'EDIT'));

  protected readonly activeTab = signal<GrnViewTab>('grn');

  protected readonly purchaseInvoice = signal<PurchaseInvoiceSummary | null>(null);
  protected readonly canPostPurchaseInvoice = computed(() => this.permissionService.can('PURCHASE_INVOICE', 'CREATE'));
  protected readonly showPostPurchaseInvoiceButton = computed(
    () => !this.purchaseInvoice() && this.detail()?.grnStatus !== 'CANCELLED' && this.canPostPurchaseInvoice(),
  );

  protected readonly postInvoiceConfirmOpen = signal(false);
  protected readonly postInvoiceSubmitting = signal(false);
  protected readonly postInvoiceError = signal<string | null>(null);
  protected readonly postInvoicePreview = signal<PurchaseInvoicePreview | null>(null);
  protected readonly postInvoicePreviewLoading = signal(false);
  protected readonly postInvoiceSuccessOpen = signal(false);

  // Item qty is the supplier's weighment slip figure, not the weighbridge's second weighment -
  // shown below the items table only as a reconciliation reference for the user.
  protected readonly weightDifference = computed(() => {
    const detail = this.detail();
    if (detail?.netWeightAsPerBill == null || detail?.netWeight == null) return null;
    return detail.netWeightAsPerBill - detail.netWeight;
  });

  constructor() {
    const grnId = this.route.snapshot.paramMap.get('grnId');

    if (!grnId) {
      this.loadError.set('No GRN was specified to view.');
      this.loading.set(false);
      return;
    }

    this.loadDetail(grnId);
  }

  private loadDetail(grnId: string): void {
    this.loading.set(true);
    this.grnService
      .getGrnForView(grnId)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (detail) => {
          if (!detail) {
            this.loadError.set('No goods receipt note was found with the requested id.');
          } else {
            this.detail.set(detail);
            this.loadPurchaseInvoice(detail.organizationId, grnId);
          }
          this.loading.set(false);
        },
        error: (error: HttpErrorResponse) => {
          this.loadError.set(extractApiError(error).message);
          this.loading.set(false);
        },
      });
  }

  private loadPurchaseInvoice(organizationId: string, grnId: string): void {
    this.purchaseInvoiceService
      .getByGrnId(organizationId, grnId)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (purchaseInvoice) => this.purchaseInvoice.set(purchaseInvoice),
        error: () => this.purchaseInvoice.set(null),
      });
  }

  protected openPostInvoiceConfirmation(): void {
    const detail = this.detail();
    if (!detail) return;

    this.postInvoiceError.set(null);
    this.postInvoicePreview.set(null);
    this.postInvoiceConfirmOpen.set(true);
    this.postInvoicePreviewLoading.set(true);

    this.purchaseInvoiceService
      .preview(detail.organizationId, detail.id)
      .then((preview) => this.postInvoicePreview.set(preview))
      .catch((error: HttpErrorResponse) => this.postInvoiceError.set(extractApiError(error).message))
      .finally(() => this.postInvoicePreviewLoading.set(false));
  }

  protected closePostInvoiceConfirmation(): void {
    this.postInvoiceConfirmOpen.set(false);
  }

  protected async confirmPostInvoice(): Promise<void> {
    const detail = this.detail();
    if (!detail) return;

    this.postInvoiceSubmitting.set(true);
    this.postInvoiceError.set(null);

    try {
      const purchaseInvoice = await this.purchaseInvoiceService.post(detail.organizationId, detail.id);
      this.purchaseInvoice.set(purchaseInvoice);
      this.postInvoiceConfirmOpen.set(false);
      this.postInvoiceSuccessOpen.set(true);
    } catch (error) {
      this.postInvoiceError.set(extractApiError(error as HttpErrorResponse).message);
    } finally {
      this.postInvoiceSubmitting.set(false);
    }
  }

  // Already on the GRN view page, so "View GRN" just dismisses the success popup - no navigation
  // needed. "Back to List" is the only option that actually navigates.
  protected closePostInvoiceSuccess(): void {
    this.postInvoiceSuccessOpen.set(false);
  }

  protected async goToListAfterPostingInvoice(): Promise<void> {
    this.postInvoiceSuccessOpen.set(false);
    await this.router.navigate(['/dashboard/grns']);
  }

  protected async goToList(): Promise<void> {
    await this.router.navigate(['/dashboard/grns']);
  }

  protected async goToEdit(): Promise<void> {
    const grnId = this.route.snapshot.paramMap.get('grnId');
    if (grnId) await this.router.navigate(['/dashboard/grns', grnId, 'edit']);
  }

  protected switchTab(tab: GrnViewTab): void {
    if (this.activeTab() === tab) return;
    this.activeTab.set(tab);
  }

  protected statusLabel(status: GrnStatus | null): string {
    if (!status) return '—';
    return GRN_STATUS_LABELS[status] ?? status;
  }
}
