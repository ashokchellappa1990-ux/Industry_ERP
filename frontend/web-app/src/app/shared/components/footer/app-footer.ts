import { ChangeDetectionStrategy, Component, inject, input } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { PlatformService } from '../../../core/services/platform.service';
import { DEFAULT_APP_CONFIG } from '../../models/app-config.model';

// Two renderings of the same copyright/attribution data (see application_settings BRANDING
// group), reused rather than duplicated: "login" for the sign-in screen footer, "app" for the
// authenticated shell footer. Both hide the "Developed by ..." segment when
// SHOW_DEVELOPER_ATTRIBUTION is false, but always show the copyright line itself.
@Component({
  selector: 'app-footer',
  template: `
    @if (mode() === 'login') {
      <p class="app-footer app-footer--login">
        © {{ config().attribution.copyrightYear }} {{ config().attribution.copyrightOwner }}. All Rights Reserved.
      </p>
    } @else {
      <p class="app-footer app-footer--app">
        {{ config().branding.applicationName }}
        @if (config().attribution.showDeveloperAttribution) {
          | Developed by
          <img
            class="app-footer__developer-logo"
            src="assets/branding/scopetosolution-logo.png"
            alt="ScopeToSolution Technologies Pvt. Ltd."
          />
          {{ config().attribution.developerName }}
        }
        | © {{ config().attribution.copyrightYear }} All Rights Reserved.
      </p>
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AppFooterComponent {
  private readonly platformService = inject(PlatformService);

  readonly mode = input<'login' | 'app'>('app');

  protected readonly config = toSignal(this.platformService.getAppConfig(), { initialValue: DEFAULT_APP_CONFIG });
}
