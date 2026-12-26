import { ChangeDetectionStrategy, Component, DestroyRef, ElementRef, HostListener, computed, inject, signal, viewChild } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Router, RouterOutlet } from '@angular/router';
import { AuthService } from '../../authentication/auth.service';
import { OrganizationService } from '../../services/organization.service';
import { BrandNameComponent } from '../../../shared/components/brand/brand-name';
import { AppFooterComponent } from '../../../shared/components/footer/app-footer';
import { type SidebarLeafItem, SidebarComponent, flattenSidebarLinks } from '../sidebar/sidebar';

const SIDEBAR_COLLAPSED_STORAGE_KEY = 'app-shell.sidebar-collapsed';

@Component({
  selector: 'app-shell',
  imports: [RouterOutlet, BrandNameComponent, SidebarComponent, AppFooterComponent],
  templateUrl: './app-shell.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AppShellComponent {
  private readonly authService = inject(AuthService);
  private readonly organizationService = inject(OrganizationService);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly elementRef = inject(ElementRef<HTMLElement>);

  protected readonly currentUser = this.authService.currentUser;
  // No stored preference yet (first visit) and a phone-width viewport - the sidebar is an
  // off-canvas drawer at this width (see _app-shell.scss), so it should start closed rather than
  // covering the whole page behind a dark backdrop before the user has done anything.
  protected readonly sidebarCollapsed = signal(
    localStorage.getItem(SIDEBAR_COLLAPSED_STORAGE_KEY) === 'true' ||
      (localStorage.getItem(SIDEBAR_COLLAPSED_STORAGE_KEY) === null && window.innerWidth <= 768),
  );
  protected readonly organizationLogoUrl = signal<string | null>(null);
  protected readonly organizationName = signal<string | null>(null);
  protected readonly userMenuOpen = signal(false);

  private readonly searchLinks = flattenSidebarLinks();
  private readonly searchInputRef = viewChild<ElementRef<HTMLInputElement>>('searchInput');
  protected readonly searchTerm = signal('');
  protected readonly searchOpen = signal(false);
  protected readonly searchResults = computed<SidebarLeafItem[]>(() => {
    const term = this.searchTerm().trim().toLowerCase();
    if (!term) return this.searchLinks;
    return this.searchLinks.filter((link) => link.label.toLowerCase().includes(term));
  });

  constructor() {
    this.destroyRef.onDestroy(() => this.revokeLogoUrl());

    // Subscribes to the shared stream (reacts to an organization created elsewhere, e.g. the
    // setup page, without needing a page reload) and separately kicks off the initial fetch.
    this.organizationService.currentOrganization$
      .pipe(takeUntilDestroyed())
      .subscribe((organization) => {
        this.organizationName.set(organization ? organization.displayName || organization.organizationName : null);
        if (organization?.hasLogo) {
          this.loadLogo();
        } else {
          this.revokeLogoUrl();
          this.organizationLogoUrl.set(null);
        }
      });

    this.organizationService
      .getCurrentOrganization()
      .pipe(takeUntilDestroyed())
      .subscribe({ next: () => {}, error: () => {} });
  }

  private loadLogo(): void {
    this.organizationService
      .getLogoBlob()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (blob) => {
          this.revokeLogoUrl();
          this.organizationLogoUrl.set(URL.createObjectURL(blob));
        },
        error: () => this.organizationLogoUrl.set(null),
      });
  }

  private revokeLogoUrl(): void {
    const existing = this.organizationLogoUrl();
    if (existing) {
      URL.revokeObjectURL(existing);
    }
  }

  protected onSidebarCollapsedChange(collapsed: boolean): void {
    this.sidebarCollapsed.set(collapsed);
    localStorage.setItem(SIDEBAR_COLLAPSED_STORAGE_KEY, String(collapsed));
  }

  protected toggleSidebar(): void {
    this.onSidebarCollapsedChange(!this.sidebarCollapsed());
  }

  protected toggleUserMenu(): void {
    this.userMenuOpen.set(!this.userMenuOpen());
  }

  protected closeUserMenu(): void {
    this.userMenuOpen.set(false);
  }

  protected openSearch(): void {
    this.searchOpen.set(true);
  }

  protected closeSearch(): void {
    this.searchOpen.set(false);
  }

  protected onSearchTermChange(value: string): void {
    this.searchTerm.set(value);
    this.searchOpen.set(true);
  }

  protected async goToSearchResult(link: SidebarLeafItem): Promise<void> {
    this.searchTerm.set('');
    this.closeSearch();
    await this.router.navigateByUrl(link.route);
  }

  @HostListener('document:click', ['$event'])
  protected onDocumentClick(event: MouseEvent): void {
    if (this.userMenuOpen() && !this.elementRef.nativeElement.querySelector('.app-shell__user-menu')?.contains(event.target as Node)) {
      this.closeUserMenu();
    }
    if (this.searchOpen() && !this.elementRef.nativeElement.querySelector('.app-shell__search')?.contains(event.target as Node)) {
      this.closeSearch();
    }
  }

  // AWS-style "[Alt+S]" shortcut hint shown inside the search box - wired to actually focus it,
  // rather than being a decorative label that does nothing.
  @HostListener('document:keydown', ['$event'])
  protected onGlobalKeydown(event: KeyboardEvent): void {
    if (event.altKey && event.key.toLowerCase() === 's') {
      event.preventDefault();
      this.searchInputRef()?.nativeElement.focus();
      this.openSearch();
    }
    if (event.key === 'Escape') {
      this.closeSearch();
    }
  }

  protected async logout(): Promise<void> {
    this.closeUserMenu();
    await this.authService.logout();
    await this.router.navigateByUrl('/login');
  }
}
