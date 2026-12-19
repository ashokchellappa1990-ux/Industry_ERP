import { Component, forwardRef, input } from '@angular/core';
import { ControlValueAccessor, NG_VALUE_ACCESSOR } from '@angular/forms';

@Component({
  selector: 'app-text-input',
  template: `
    <div class="app-field">
      <label class="app-field__label" [for]="inputId()">{{ label() }}</label>
      <div class="app-input-wrapper">
        <input
          [id]="inputId()"
          class="app-input"
          [class.is-invalid]="invalid()"
          [type]="type()"
          [placeholder]="placeholder()"
          [attr.autocomplete]="autocomplete()"
          [disabled]="disabled"
          [value]="value"
          (input)="onInput($event)"
          (blur)="onTouched()"
        />
      </div>
      @if (invalid() && errorMessage()) {
        <span class="app-field__error">{{ errorMessage() }}</span>
      }
    </div>
  `,
  providers: [
    {
      provide: NG_VALUE_ACCESSOR,
      useExisting: forwardRef(() => TextInputComponent),
      multi: true,
    },
  ],
})
export class TextInputComponent implements ControlValueAccessor {
  readonly label = input('');
  readonly type = input<'text' | 'email'>('text');
  readonly placeholder = input('');
  readonly autocomplete = input('off');
  readonly invalid = input(false);
  readonly errorMessage = input<string | null>(null);
  readonly inputId = input(`app-text-input-${Math.random().toString(36).slice(2)}`);

  protected value = '';
  protected disabled = false;

  private onChange: (value: string) => void = () => {};
  protected onTouched: () => void = () => {};

  writeValue(value: string): void {
    this.value = value ?? '';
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

  protected onInput(event: Event): void {
    const value = (event.target as HTMLInputElement).value;
    this.value = value;
    this.onChange(value);
  }
}
