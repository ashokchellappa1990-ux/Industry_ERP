import { DatePipe } from '@angular/common';
import type { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router } from '@angular/router';
import { ItemService } from '../../../../core/services/item.service';
import { PermissionService } from '../../../../core/services/permission.service';
import { AlertComponent } from '../../../../shared/components/alerts/alert/alert';
import { ButtonComponent } from '../../../../shared/components/buttons/button/button';
import { AppLoaderComponent } from '../../../../shared/components/loader/app-loader';
import { PageHeaderComponent } from '../../../../shared/components/page-header/page-header';
import type { ItemViewDetail } from '../../../../shared/models/item.model';
import { extractApiError } from '../../../../shared/utilities/api-error.util';

// A dedicated, full-page read view (breadcrumb + page header + Back button), mirroring
// customer-view's structure. The uploaded image, unlike the rest of this read-only detail, is
// fetched as a Blob and converted to an object URL - a plain <img src="<backend-url>"> wouldn't
// carry the session cookie cross-origin under SameSite=Lax, the same reason app-shell does this
// for the organization logo.
@Component({
  selector: 'app-item-view-page',
  imports: [DatePipe, AlertComponent, ButtonComponent, PageHeaderComponent, AppLoaderComponent],
  templateUrl: './item-view.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ItemViewPage {
  private readonly itemService = inject(ItemService);
  private readonly permissionService = inject(PermissionService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly detail = signal<ItemViewDetail | null>(null);
  protected readonly loading = signal(true);
  protected readonly loadError = signal<string | null>(null);
  protected readonly imageUrl = signal<string | null>(null);
  protected readonly canEdit = computed(() => this.permissionService.can('ITEM', 'EDIT'));

  constructor() {
    this.destroyRef.onDestroy(() => this.revokeImageUrl());

    const itemId = this.route.snapshot.paramMap.get('itemId');

    if (!itemId) {
      this.loadError.set('No item was specified to view.');
      this.loading.set(false);
      return;
    }

    this.itemService
      .getItemForView(itemId)
      .pipe(takeUntilDestroyed())
      .subscribe({
        next: (detail) => {
          if (!detail) {
            this.loadError.set('No item was found with the requested id.');
          } else {
            this.detail.set(detail);
            if (detail.hasImage) {
              this.loadImage(itemId);
            }
          }
          this.loading.set(false);
        },
        error: (error: HttpErrorResponse) => {
          this.loadError.set(extractApiError(error).message);
          this.loading.set(false);
        },
      });
  }

  private loadImage(itemId: string): void {
    this.itemService
      .getItemImageBlob(itemId)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (blob) => {
          this.revokeImageUrl();
          this.imageUrl.set(URL.createObjectURL(blob));
        },
        error: () => this.imageUrl.set(null),
      });
  }

  private revokeImageUrl(): void {
    const existing = this.imageUrl();
    if (existing) {
      URL.revokeObjectURL(existing);
    }
  }

  protected async goToList(): Promise<void> {
    await this.router.navigate(['/dashboard/items']);
  }

  protected async goToEdit(): Promise<void> {
    const itemId = this.route.snapshot.paramMap.get('itemId');
    if (itemId) await this.router.navigate(['/dashboard/items', itemId, 'edit']);
  }
}
