import { Injectable, inject } from '@angular/core';
import { Title } from '@angular/platform-browser';
import type { RouterStateSnapshot } from '@angular/router';
import { TitleStrategy } from '@angular/router';
import { DEFAULT_APP_CONFIG } from '../../shared/models/app-config.model';
import { PlatformService } from '../services/platform.service';

// Route `title` values stay short and page-specific (e.g. "Sign In"); this strategy appends the
// database-driven application name, so renaming the product in application_settings updates
// every browser tab title without touching route configuration.
@Injectable()
export class AppTitleStrategy extends TitleStrategy {
  private readonly title = inject(Title);
  private readonly platformService = inject(PlatformService);

  override updateTitle(snapshot: RouterStateSnapshot): void {
    const pageTitle = this.buildTitle(snapshot);

    // getAppConfig() is a shareReplay(1) stream already resolved by the app's bootstrap
    // initializer, so this subscribe/unsubscribe pair is a synchronous read of its cached value,
    // not a new HTTP request.
    let applicationName = DEFAULT_APP_CONFIG.branding.applicationName;
    this.platformService.getAppConfig().subscribe((config) => (applicationName = config.branding.applicationName)).unsubscribe();

    this.title.setTitle(pageTitle ? `${pageTitle} — ${applicationName}` : applicationName);
  }
}
