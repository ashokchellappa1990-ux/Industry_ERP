import { DatePipe } from '@angular/common';
import type { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router } from '@angular/router';
import { GateEntryService } from '../../../../core/services/gate-entry.service';
import { PermissionService } from '../../../../core/services/permission.service';
import { AlertComponent } from '../../../../shared/components/alerts/alert/alert';
import { ButtonComponent } from '../../../../shared/components/buttons/button/button';
import { AppLoaderComponent } from '../../../../shared/components/loader/app-loader';
import { PageHeaderComponent } from '../../../../shared/components/page-header/page-header';
import { GATE_ENTRY_STATUS_SEQUENCE, type GateEntryViewDetail } from '../../../../shared/models/gate-entry.model';
import { extractApiError } from '../../../../shared/utilities/api-error.util';

@Component({
  selector: 'app-gate-entry-view-page',
  imports: [DatePipe, AlertComponent, ButtonComponent, PageHeaderComponent, AppLoaderComponent],
  templateUrl: './gate-entry-view.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class GateEntryViewPage {
  private readonly gateEntryService = inject(GateEntryService);
  private readonly permissionService = inject(PermissionService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly detail = signal<GateEntryViewDetail | null>(null);
  protected readonly loading = signal(true);
  protected readonly loadError = signal<string | null>(null);
  protected readonly actionError = signal<string | null>(null);
  protected readonly actionSubmitting = signal(false);
  protected readonly canEdit = computed(() => this.permissionService.can('VEHICLE_GATE_ENTRY', 'EDIT'));

  protected readonly statusSequence = GATE_ENTRY_STATUS_SEQUENCE;

  protected readonly nextAction = computed(() => {
    const detail = this.detail();
    if (!detail) return null;
    return this.statusSequence.find((step) => step.status === detail.gateEntryStatus) ?? null;
  });

  protected readonly nextStep = computed(() => {
    const current = this.nextAction();
    if (!current) return null;
    const currentIndex = this.statusSequence.findIndex((step) => step.status === current.status);
    return this.statusSequence[currentIndex + 1] ?? null;
  });

  constructor() {
    const gateEntryId = this.route.snapshot.paramMap.get('gateEntryId');

    if (!gateEntryId) {
      this.loadError.set('No gate entry was specified to view.');
      this.loading.set(false);
      return;
    }

    this.loadDetail(gateEntryId);
  }

  private loadDetail(gateEntryId: string): void {
    this.loading.set(true);
    this.gateEntryService
      .getGateEntryForView(gateEntryId)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (detail) => {
          if (!detail) {
            this.loadError.set('No gate entry was found with the requested id.');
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

  protected statusLabel(status: string): string {
    return this.statusSequence.find((step) => step.status === status)?.label ?? status;
  }

  protected async performNextAction(): Promise<void> {
    const detail = this.detail();
    const step = this.nextStep();
    if (!detail || !step?.action) return;

    this.actionSubmitting.set(true);
    this.actionError.set(null);

    try {
      await this.gateEntryService.transitionStatus(detail.id, step.action);
      this.loadDetail(detail.id);
    } catch (error) {
      this.actionError.set(extractApiError(error as HttpErrorResponse).message);
    } finally {
      this.actionSubmitting.set(false);
    }
  }

  protected async goToList(): Promise<void> {
    await this.router.navigate(['/dashboard/gate-entries']);
  }

  protected async goToEdit(): Promise<void> {
    const gateEntryId = this.route.snapshot.paramMap.get('gateEntryId');
    if (gateEntryId) await this.router.navigate(['/dashboard/gate-entries', gateEntryId, 'edit']);
  }
}
