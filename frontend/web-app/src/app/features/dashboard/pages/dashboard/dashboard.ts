import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router } from '@angular/router';
import { AuthService } from '../../../../core/authentication/auth.service';
import { OrganizationService } from '../../../../core/services/organization.service';
import { AlertComponent } from '../../../../shared/components/alerts/alert/alert';
import { ButtonComponent } from '../../../../shared/components/buttons/button/button';
import { PageHeaderComponent } from '../../../../shared/components/page-header/page-header';
import type { OrganizationSummary } from '../../../../shared/models/organization.model';

@Component({
  selector: 'app-dashboard-page',
  imports: [AlertComponent, ButtonComponent, PageHeaderComponent],
  templateUrl: './dashboard.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DashboardPage {
  private readonly authService = inject(AuthService);
  private readonly organizationService = inject(OrganizationService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);

  protected readonly currentUser = this.authService.currentUser;
  protected readonly organization = signal<OrganizationSummary | null>(null);
  protected readonly organizationLoading = signal(true);
  protected readonly justCreated = signal(this.route.snapshot.queryParamMap.get('organizationCreated') === 'true');
  protected readonly logoWarning = signal(this.route.snapshot.queryParamMap.get('logoWarning') === 'true');

  private readonly organizationSubscription = this.organizationService
    .getCurrentOrganization()
    .pipe(takeUntilDestroyed())
    .subscribe({
      next: (organization) => {
        this.organization.set(organization);
        this.organizationLoading.set(false);
      },
      error: () => this.organizationLoading.set(false),
    });

  protected async goToOrganizationSetup(): Promise<void> {
    await this.router.navigateByUrl('/dashboard/organization-setup');
  }
}
