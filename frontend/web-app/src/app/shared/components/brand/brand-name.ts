import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { PlatformService } from '../../../core/services/platform.service';
import { DEFAULT_APP_CONFIG, type WordmarkSegment } from '../../models/app-config.model';

// Renders the application name as a segmented, brand-coloured wordmark (e.g. "RockToFort ERP"
// with each word in its own configured colour) - no wrapper element, so pages are free to place
// it inside whatever heading/markup they need, e.g. `<h1><app-brand-name /></h1>`. Both the text
// segments and their colours are loaded from application_settings (see PlatformService), so
// neither the name nor its colour mapping is hardcoded here.
//
// These are the true brand colours, tuned for a light background. Any placement on a dark
// background (e.g. the login page's brand panel, or the application sidebar) renders this behind
// its own light backdrop plate instead of swapping to a different colour set - the published
// brand colours should always look the same, not a contrast-driven tint.
@Component({
  selector: 'app-brand-name',
  template: `
    @for (segment of segments(); track $index) {
      <span [style.color]="colorFor(segment.role)">{{ segment.text }}</span>
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class BrandNameComponent {
  private readonly platformService = inject(PlatformService);

  // Drops a trailing "ERP" segment for tight spaces (the sidebar logo) - the full configured
  // name/wordmark is unchanged; this only affects what this one placement renders.
  readonly compact = input(false);

  private readonly appConfig = toSignal(this.platformService.getAppConfig(), { initialValue: DEFAULT_APP_CONFIG });

  protected readonly segments = computed<WordmarkSegment[]>(() => {
    const all = this.appConfig().branding.wordmark;
    return this.compact() ? all.filter((segment) => segment.text.trim().toUpperCase() !== 'ERP') : all;
  });

  protected colorFor(role: WordmarkSegment['role']): string {
    const colors = this.appConfig().branding.wordmarkColors;
    if (role === 'secondary') return colors.secondary;
    if (role === 'accent') return colors.accent;
    return colors.primary;
  }
}
