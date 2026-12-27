import { DatePipe, DecimalPipe } from '@angular/common';
import type { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router } from '@angular/router';
import { GrnService } from '../../../../core/services/grn.service';
import { PermissionService } from '../../../../core/services/permission.service';
import { AlertComponent } from '../../../../shared/components/alerts/alert/alert';
import { ButtonComponent } from '../../../../shared/components/buttons/button/button';
import { AppLoaderComponent } from '../../../../shared/components/loader/app-loader';
import { PageHeaderComponent } from '../../../../shared/components/page-header/page-header';
import { GRN_STATUS_LABELS } from '../../../../shared/models/grn.model';
import type { GrnStatus, GrnViewDetail } from '../../../../shared/models/grn.model';
import { extractApiError } from '../../../../shared/utilities/api-error.util';

@Component({
  selector: 'app-grn-view-page',
  imports: [DatePipe, DecimalPipe, AlertComponent, ButtonComponent, PageHeaderComponent, AppLoaderComponent],
  templateUrl: './grn-view.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class GrnViewPage {
  private readonly grnService = inject(GrnService);
  private readonly permissionService = inject(PermissionService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly detail = signal<GrnViewDetail | null>(null);
  protected readonly loading = signal(true);
  protected readonly loadError = signal<string | null>(null);
  protected readonly actionError = signal<string | null>(null);
  protected readonly actionSubmitting = signal(false);
  protected readonly canEdit = computed(() => this.permissionService.can('GOODS_RECEIPT_NOTE', 'EDIT'));

  protected readonly canCancel = computed(() => this.detail()?.grnStatus === 'DRAFT' || this.detail()?.grnStatus === 'POSTED');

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
          }
          this.loading.set(false);
        },
        error: (error: HttpErrorResponse) => {
          this.loadError.set(extractApiError(error).message);
          this.loading.set(false);
        },
      });
  }

  protected async cancelGrn(): Promise<void> {
    await this.performAction('cancel');
  }

  private async performAction(action: 'post' | 'cancel'): Promise<void> {
    const detail = this.detail();
    if (!detail) return;

    this.actionSubmitting.set(true);
    this.actionError.set(null);

    try {
      await this.grnService.transitionStatus(detail.id, action);
      this.loadDetail(detail.id);
    } catch (error) {
      this.actionError.set(extractApiError(error as HttpErrorResponse).message);
    } finally {
      this.actionSubmitting.set(false);
    }
  }

  protected async goToList(): Promise<void> {
    await this.router.navigate(['/dashboard/grns']);
  }

  protected async goToEdit(): Promise<void> {
    const grnId = this.route.snapshot.paramMap.get('grnId');
    if (grnId) await this.router.navigate(['/dashboard/grns', grnId, 'edit']);
  }

  protected statusLabel(status: GrnStatus | null): string {
    if (!status) return '—';
    return GRN_STATUS_LABELS[status] ?? status;
  }
}
