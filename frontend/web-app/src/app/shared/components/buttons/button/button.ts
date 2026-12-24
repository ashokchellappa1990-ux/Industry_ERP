import { Component, input } from '@angular/core';

@Component({
  selector: 'app-button',
  template: `
    <button
      [type]="type()"
      class="app-btn"
      [class.app-btn--primary]="variant() === 'primary'"
      [class.app-btn--secondary]="variant() === 'secondary'"
      [class.app-btn--accent]="variant() === 'accent'"
      [class.app-btn--outline]="variant() === 'outline'"
      [class.is-loading]="loading()"
      [disabled]="disabled() || loading()"
    >
      @if (loading()) {
        <svg class="app-btn__spinner" viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <circle cx="12" cy="12" r="10" stroke="currentColor" stroke-width="3" stroke-opacity="0.25" />
          <path d="M22 12a10 10 0 0 0-10-10" stroke="currentColor" stroke-width="3" stroke-linecap="round" />
        </svg>
      }
      <ng-content />
    </button>
  `,
})
export class ButtonComponent {
  readonly type = input<'button' | 'submit'>('button');
  readonly variant = input<'primary' | 'secondary' | 'accent' | 'outline'>('primary');
  readonly disabled = input(false);
  readonly loading = input(false);
}
