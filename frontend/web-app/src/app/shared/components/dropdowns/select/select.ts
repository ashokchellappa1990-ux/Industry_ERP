import { Component, ElementRef, afterRenderEffect, forwardRef, input, viewChild } from '@angular/core';
import { ControlValueAccessor, NG_VALUE_ACCESSOR } from '@angular/forms';

export interface SelectOption {
  value: string;
  label: string;
}

@Component({
  selector: 'app-select',
  template: `
    <div class="app-field">
      @if (label()) {
        <label class="app-field__label" [for]="inputId()">
          {{ label() }}
          @if (required()) {
            <span class="app-field__required" aria-hidden="true">*</span>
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
        <select
          #selectEl
          [id]="inputId()"
          class="app-input app-select"
          [class.is-invalid]="invalid()"
          [class.app-input--with-leading-icon]="leadingIcon()"
          [class.app-input--with-trailing-action]="trailingAction()"
          [attr.aria-label]="label() ? null : ariaLabel()"
          [attr.aria-required]="required() || null"
          [disabled]="disabled"
          [value]="value"
          (change)="onSelect($event)"
          (blur)="onTouched()"
        >
          <option value="" disabled>{{ placeholder() }}</option>
          @for (option of options(); track option.value) {
            <option [value]="option.value">{{ option.label }}</option>
          }
        </select>
        @if (trailingAction()) {
          <ng-content select="[trailing-action]" />
        }
      </div>
      @if (invalid() && errorMessage()) {
        <span class="app-field__error">{{ errorMessage() }}</span>
      }
    </div>
  `,
  providers: [
    {
      provide: NG_VALUE_ACCESSOR,
      useExisting: forwardRef(() => SelectComponent),
      multi: true,
    },
  ],
})
export class SelectComponent implements ControlValueAccessor {
  readonly label = input('');
  readonly ariaLabel = input<string | null>(null);
  readonly hint = input<string | null>(null);
  readonly required = input(false);
  readonly leadingIcon = input(false);
  readonly trailingAction = input(false);
  readonly placeholder = input('Select…');
  readonly options = input<SelectOption[]>([]);
  readonly invalid = input(false);
  readonly errorMessage = input<string | null>(null);
  readonly inputId = input(`app-select-${Math.random().toString(36).slice(2)}`);

  // See TextInputComponent's own writeValue() for why this direct native write is necessary, not
  // just updating the `value` field the [value] binding reads from.
  private readonly selectEl = viewChild<ElementRef<HTMLSelectElement>>('selectEl');

  protected value = '';
  protected disabled = false;

  private onChange: (value: string) => void = () => {};
  protected onTouched: () => void = () => {};

  constructor() {
    // writeValue() can fire (e.g. a FormControl constructed with a real initial value) before the
    // @for loop below has rendered any <option> element - setting the native <select>'s value at
    // that moment is a silent no-op (no matching option yet), and since `value` doesn't change
    // again afterward, nothing ever re-applies it once the options do render, leaving the select
    // stuck on the browser's default (first) option. A plain effect() still runs too early (before
    // the @for block has painted), so this needs afterRenderEffect - re-syncing once the DOM has
    // actually been updated, re-running whenever the option list itself changes.
    afterRenderEffect(() => {
      this.options();
      this.syncElementValue();
    });
  }

  writeValue(value: string): void {
    this.value = value ?? '';
    this.syncElementValue();
  }

  private syncElementValue(): void {
    const element = this.selectEl()?.nativeElement;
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

  protected onSelect(event: Event): void {
    const value = (event.target as HTMLSelectElement).value;
    this.value = value;
    this.onChange(value);
  }
}
