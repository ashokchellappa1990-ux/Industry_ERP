import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { evaluatePasswordStrength } from '../../utilities/password-policy.util';

@Component({
  selector: 'app-password-strength',
  template: `
    <div class="password-strength">
      <div class="password-strength__meter" [attr.data-level]="result().level" aria-hidden="true">
        <span class="password-strength__segment"></span>
        <span class="password-strength__segment"></span>
        <span class="password-strength__segment"></span>
        <span class="password-strength__segment"></span>
      </div>

      <p class="password-strength__label" aria-live="polite">
        Password strength: <strong>{{ result().levelLabel }}</strong>
      </p>

      <ul class="password-strength__rules">
        @for (rule of result().rules; track rule.key) {
          <li class="password-strength__rule" [class.password-strength__rule--met]="rule.met">
            <span class="password-strength__rule-icon" aria-hidden="true">{{ rule.met ? '✓' : '○' }}</span>
            {{ rule.label }}
          </li>
        }
      </ul>
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PasswordStrengthComponent {
  readonly password = input('');

  protected readonly result = computed(() => evaluatePasswordStrength(this.password()));
}
