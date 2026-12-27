import { Component, ElementRef, forwardRef, input, viewChild } from '@angular/core';
import { ControlValueAccessor, NG_VALUE_ACCESSOR } from '@angular/forms';

@Component({
  selector: 'app-text-input',
  template: `
    <div class="app-field">
      @if (label()) {
        <label class="app-field__label" [for]="inputId()">
          {{ label() }}
          @if (required()) {
            <span class="app-field__required" aria-hidden="true">*</span>
          }
          @if (labelSuffix()) {
            <span class="app-field__label-suffix">{{ labelSuffix() }}</span>
          }
        </label>
      }
      @if (hint()) {
        <p class="app-field__hint" [title]="hint()">{{ hint() }}</p>
      }
      <div class="app-input-wrapper">
        @if (leadingIcon()) {
          <span class="app-input__leading-icon" aria-hidden="true">
            <ng-content select="[leading-icon]" />
          </span>
        }
        <input
          #inputEl
          [id]="inputId()"
          class="app-input"
          [class.is-invalid]="invalid()"
          [class.app-input--with-leading-icon]="leadingIcon()"
          [class.app-input--with-counter]="maxLength()"
          [class.app-input--num]="numeric()"
          [type]="type()"
          [placeholder]="placeholder()"
          [attr.autocomplete]="autocomplete()"
          [attr.inputmode]="inputMode()"
          [attr.maxlength]="maxLength()"
          [attr.aria-label]="label() ? null : ariaLabel()"
          [attr.aria-required]="required() || null"
          [disabled]="disabled"
          [value]="value"
          (input)="onInput($event)"
          (blur)="onTouched()"
        />
        @if (maxLength()) {
          <span class="app-field__counter app-field__counter--inline">{{ value.length }} / {{ maxLength() }}</span>
        }
      </div>
      @if (belowHint()) {
        <p class="app-field__hint app-field__hint--below" [title]="belowHint()">{{ belowHint() }}</p>
      }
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
  readonly ariaLabel = input<string | null>(null);
  readonly hint = input<string | null>(null);
  // Rendered below the input itself (unlike hint(), which sits above it between the label and the
  // input) - for a value that depends on what the user just typed (e.g. GRN's Transit Pass value
  // calculation), where showing it above would visually misalign this field's input against
  // sibling fields in the same row that have no hint of their own.
  readonly belowHint = input<string | null>(null);
  // A short note inline with the label itself (e.g. "Rate: ₹154/Kg") - distinct from hint()/
  // belowHint(), which are both full-width lines of their own.
  readonly labelSuffix = input<string | null>(null);
  readonly required = input(false);
  readonly leadingIcon = input(false);
  readonly type = input<'text' | 'email' | 'tel' | 'url' | 'date' | 'datetime-local'>('text');
  readonly placeholder = input('');
  readonly autocomplete = input('off');
  readonly inputMode = input<string | null>(null);
  readonly maxLength = input<number | null>(null);
  readonly digitsOnly = input(false);
  // Matches a SINGLE allowed character (e.g. /[A-Za-z0-9 .,&'()-]/), not a whole-string
  // Validators.pattern(...) regex - every keystroke is tested against it and silently dropped
  // if it doesn't match, so the field can never contain a disallowed character in the first place.
  readonly charPattern = input<RegExp | null>(null);
  readonly uppercase = input(false);
  // Right-aligns the digits, for a numeric field sitting beside right-aligned computed columns
  // (e.g. GRN's Rate (PP) next to Tax Value/Gross Value).
  readonly numeric = input(false);
  readonly invalid = input(false);
  readonly errorMessage = input<string | null>(null);
  readonly inputId = input(`app-text-input-${Math.random().toString(36).slice(2)}`);

  // A plain FormControl.setValue() reliably calls writeValue() (confirmed via @angular/forms
  // source), but the resulting [value]="value" template re-render is not guaranteed to reach a
  // mounted native <input> on every change-detection pass. Writing the native element's value
  // directly here - not just the component's own `value` field - is what actually guarantees the
  // visible input reflects a programmatic update (e.g. prefilling an edit form, or a "same as X"
  // copy action), independent of whatever change-detection pass happens to run afterward.
  private readonly inputEl = viewChild<ElementRef<HTMLInputElement>>('inputEl');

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

  protected onInput(event: Event): void {
    const inputElement = event.target as HTMLInputElement;
    let value = inputElement.value;

    if (this.digitsOnly()) {
      value = value.replace(/\D/g, '');
    }

    const charPattern = this.charPattern();
    if (charPattern) {
      value = Array.from(value)
        .filter((char) => charPattern.test(char))
        .join('');
    }

    if (this.uppercase()) {
      value = value.toUpperCase();
    }

    if (value !== inputElement.value) {
      inputElement.value = value;
    }

    this.value = value;
    this.onChange(value);
  }
}
