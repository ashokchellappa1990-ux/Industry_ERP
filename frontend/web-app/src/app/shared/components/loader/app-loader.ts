import { ChangeDetectionStrategy, Component, input } from '@angular/core';

// The one shared loading indicator for the whole app - a label plus a three-dot progress
// animation. `overlay` mode is the full-screen takeover (route transitions, a whole page's first
// load); the default inline mode is a small, compact version that drops into a page section.
@Component({
  selector: 'app-loader',
  templateUrl: './app-loader.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AppLoaderComponent {
  readonly overlay = input(false);
  readonly size = input<'small' | 'medium' | 'large'>('medium');
  readonly label = input<string | null>(null);
}
