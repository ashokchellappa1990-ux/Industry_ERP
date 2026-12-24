import { Component, ElementRef, forwardRef, input, output, signal, viewChild } from '@angular/core';
import { ControlValueAccessor, NG_VALUE_ACCESSOR } from '@angular/forms';

@Component({
  selector: 'app-password-input',
  template: `
    <div class="app-field">
      <label class="app-field__label" [for]="inputId()">{{ label() }}</label>
      <div class="app-input-wrapper">
        @if (leadingIcon()) {
          <span class="app-input__leading-icon" aria-hidden="true">
            <ng-content select="[leading-icon]" />
          </span>
        }
        <input
          #inputEl
          [id]="inputId()"
          class="app-input app-input--with-trailing-action"
          [class.is-invalid]="invalid()"
          [class.app-input--with-leading-icon]="leadingIcon()"
          [type]="isVisible() ? 'text' : 'password'"
          [placeholder]="placeholder()"
          autocomplete="current-password"
          [attr.maxlength]="maxLength()"
          [disabled]="disabled"
          [value]="value"
          (input)="onInput($event)"
          (focus)="focusedChange.emit(true)"
          (blur)="onTouched(); focusedChange.emit(false)"
        />
        <button
          type="button"
          class="app-input__trailing-action"
          [attr.aria-label]="isVisible() ? 'Hide password' : 'Show password'"
          (click)="toggleVisibility()"
        >
          @if (isVisible()) {
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
              <path
                d="M3 3l18 18M10.6 10.6a2 2 0 0 0 2.83 2.83M6.7 6.7C4.6 8.1 3 10 2 12c1.6 3.4 5.3 7 10 7 1.6 0 3.1-.4 4.4-1.1M9.9 4.2A10.9 10.9 0 0 1 12 4c4.7 0 8.4 3.6 10 7-1 1.9-2.4 3.7-4.1 5"
                stroke="currentColor"
                stroke-width="1.6"
                stroke-linecap="round"
              />
            </svg>
          } @else {
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
              <path
                d="M2 12c1.6-3.4 5.3-7 10-7s8.4 3.6 10 7c-1.6 3.4-5.3 7-10 7s-8.4-3.6-10-7Z"
                stroke="currentColor"
                stroke-width="1.6"
              />
              <circle cx="12" cy="12" r="3" stroke="currentColor" stroke-width="1.6" />
            </svg>
          }
        </button>
      </div>
      @if (invalid() && errorMessage()) {
        <span class="app-field__error">{{ errorMessage() }}</span>
      } @else if (maxLength()) {
        <span class="app-field__counter">{{ value.length }} / {{ maxLength() }}</span>
      }
    </div>
  `,
  providers: [
    {
      provide: NG_VALUE_ACCESSOR,
      useExisting: forwardRef(() => PasswordInputComponent),
      multi: true,
    },
  ],
})
export class PasswordInputComponent implements ControlValueAccessor {
  readonly label = input('Password');
  readonly leadingIcon = input(false);
  readonly placeholder = input('');
  readonly maxLength = input<number | null>(null);
  readonly invalid = input(false);
  readonly errorMessage = input<string | null>(null);
  readonly inputId = input(`app-password-input-${Math.random().toString(36).slice(2)}`);

  readonly focusedChange = output<boolean>();

  // See TextInputComponent's own writeValue() for why this direct native write is necessary, not
  // just updating the `value` field the [value] binding reads from.
  private readonly inputEl = viewChild<ElementRef<HTMLInputElement>>('inputEl');

  protected readonly isVisible = signal(false);
  protected value = '';
  protected disabled = false;

  private onChange: (value: string) => void = () => {};
  protected onTouched: () => void = () => {};

  writeValue(value: string): void {
    this.value = value ?? '';
    const element = this.inputEl()?.nativeElement;
    if (element && element.value !== this.value) {
      element.value = this.value;
    }
  }

  registerOnChange(fn: (value: string) => void): void {
    this.onChange = fn;
  }

  registerOnTouched(fn: () => void): void {
    this.onTouched = fn;
  }

  setDisabledState(isDisabled: boolean): void {
    this.disabled = isDisabled;
  }

  protected toggleVisibility(): void {
    this.isVisible.update((value) => !value);
  }

  protected onInput(event: Event): void {
    const value = (event.target as HTMLInputElement).value;
    this.value = value;
    this.onChange(value);
  }
}
