import { ChangeDetectionStrategy, Component, input } from '@angular/core';

// The one shared branded loading indicator for the whole app - the "Business Scope -> Engineering
// -> Solution" build animation (blue, then teal, then orange) based on the ScopeToSolution "S"
// emblem. `overlay` mode is the full-screen takeover (route transitions, a whole page's first
// load); the default inline mode is a small, compact version that drops into a page section in
// place of a plain "Loading..." line.
//
// Known deviation from the branding rule recorded elsewhere in this app (ScopeToSolution appears
// only as small developer-attribution text, never as the app's own logo/icon): the user explicitly
// asked, after being shown this tradeoff, for the literal ScopeToSolution "S" emblem and wordmark
// to be used here as the loader. Confirmed in-conversation; see also ARCHITECTURE.md "Known
// deviations".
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
