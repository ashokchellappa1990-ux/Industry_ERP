import { Component, input } from '@angular/core';

@Component({
  selector: 'app-alert',
  template: `
    <div class="app-alert app-alert--{{ variant() }}" role="alert">
      <span>{{ message() }}</span>
    </div>
  `,
})
export class AlertComponent {
  readonly variant = input<'danger'>('danger');
  readonly message = input.required<string>();
}
