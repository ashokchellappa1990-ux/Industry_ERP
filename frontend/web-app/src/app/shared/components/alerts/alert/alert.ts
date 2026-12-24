import { Component, input } from '@angular/core';

@Component({
  selector: 'app-alert',
  template: `
    <div class="app-alert app-alert--{{ variant() }}" role="alert">
      @if (messages().length > 0) {
        <ul>
          @for (item of messages(); track item) {
            <li>{{ item }}</li>
          }
        </ul>
      } @else {
        <span>{{ message() }}</span>
      }
    </div>
  `,
})
export class AlertComponent {
  readonly variant = input<'danger' | 'success' | 'warning'>('danger');
  // Either a single message, or a list of messages (e.g. several non-blocking save warnings) -
  // whichever is supplied is rendered; message() is ignored once messages() is non-empty.
  readonly message = input<string>('');
  readonly messages = input<string[]>([]);
}
