import { Component, ElementRef, computed, effect, forwardRef, input, signal, viewChild } from '@angular/core';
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
      <div class="app-input-wrapper app-combobox" [class.app-combobox--open]="isOpen()">
        @if (leadingIcon()) {
          <span class="app-input__leading-icon" aria-hidden="true">
            <ng-content select="[leading-icon]" />
          </span>
        }
        <input
          #inputEl
          type="text"
          autocomplete="off"
          role="combobox"
          [id]="inputId()"
          class="app-input app-combobox__input"
          [class.is-invalid]="invalid()"
          [class.app-input--with-leading-icon]="leadingIcon()"
          [class.app-input--with-trailing-action]="trailingAction()"
          [class.app-combobox__input--with-chevron]="!trailingAction()"
          [attr.aria-label]="label() ? null : ariaLabel()"
          [attr.aria-required]="required() || null"
          [attr.aria-expanded]="isOpen()"
          [attr.aria-controls]="listboxId()"
          [attr.aria-activedescendant]="activeDescendantId()"
          aria-autocomplete="list"
          aria-haspopup="listbox"
          [placeholder]="placeholder()"
          [disabled]="disabled"
          [value]="query()"
          (focus)="onFocus()"
          (input)="onInput($event)"
          (keydown)="onKeydown($event)"
          (blur)="onBlur()"
        />
        @if (trailingAction()) {
          <ng-content select="[trailing-action]" />
        } @else {
          <button
            type="button"
            class="app-combobox__chevron"
            tabindex="-1"
            aria-hidden="true"
            [disabled]="disabled"
            (mousedown)="$event.preventDefault()"
            (click)="toggleOpen()"
          >
            <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
              <path d="m6 9 6 6 6-6" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" />
            </svg>
          </button>
        }
        @if (isOpen()) {
          <ul class="app-combobox__listbox" role="listbox" [id]="listboxId()" (mousedown)="$event.preventDefault()">
            @if (filteredOptions().length === 0) {
              <li class="app-combobox__empty">{{ query().trim() ? 'No matches found' : 'No options available' }}</li>
            } @else {
              @for (option of filteredOptions(); track option.value; let i = $index) {
                <li
                  [id]="optionId(i)"
                  role="option"
                  class="app-combobox__option"
                  [class.app-combobox__option--highlighted]="i === highlightedIndex()"
                  [class.app-combobox__option--selected]="option.value === selectedValue()"
                  [attr.aria-selected]="option.value === selectedValue()"
                  (click)="selectOption(option)"
                  (mouseenter)="highlightedIndex.set(i)"
                >
                  {{ option.label }}
                </li>
              }
            }
          </ul>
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

  private readonly inputEl = viewChild<ElementRef<HTMLInputElement>>('inputEl');

  protected readonly selectedValue = signal('');
  protected readonly isOpen = signal(false);
  protected readonly highlightedIndex = signal(-1);
  // What's shown in the text box: the typed-so-far search text while open, resynced to the
  // selected option's own label the moment the listbox closes (blur, Escape, or a selection) - see
  // the constructor effect below.
  protected readonly query = signal('');

  protected disabled = false;

  private onChange: (value: string) => void = () => {};
  protected onTouched: () => void = () => {};

  protected readonly selectedLabel = computed(() => this.options().find((option) => option.value === this.selectedValue())?.label ?? '');

  // Filtering only kicks in once the typed query reaches 3 characters - below that (including
  // right when the box opens, before anything's been typed) the full option list stays visible so
  // browsing without typing still works like a plain dropdown.
  protected readonly filteredOptions = computed(() => {
    const options = this.options();
    if (!this.isOpen()) return options;
    const query = this.query().trim().toLowerCase();
    if (query.length < 3) return options;
    return options.filter((option) => option.label.toLowerCase().includes(query));
  });

  constructor() {
    // Keeps the input's displayed text in sync with the selected option's label whenever the
    // listbox isn't open for editing - covers the initial render, a value written by writeValue()
    // before its matching option has arrived yet (options() resolving later re-triggers this), and
    // reverting whatever the user typed back to the real selection on blur/Escape without a pick.
    effect(() => {
      const label = this.selectedLabel();
      if (!this.isOpen()) {
        this.query.set(label);
      }
    });
  }

  writeValue(value: string): void {
    this.selectedValue.set(value ?? '');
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

  protected listboxId(): string {
    return `${this.inputId()}-listbox`;
  }

  protected optionId(index: number): string {
    return `${this.inputId()}-option-${index}`;
  }

  protected activeDescendantId(): string | null {
    return this.isOpen() && this.highlightedIndex() >= 0 ? this.optionId(this.highlightedIndex()) : null;
  }

  protected onFocus(): void {
    this.open();
    this.inputEl()?.nativeElement.select();
  }

  protected onInput(event: Event): void {
    this.query.set((event.target as HTMLInputElement).value);
    this.isOpen.set(true);
    this.highlightedIndex.set(0);
  }

  protected onBlur(): void {
    this.close();
    this.onTouched();
  }

  protected onKeydown(event: KeyboardEvent): void {
    if (this.disabled) return;
    switch (event.key) {
      case 'ArrowDown':
        event.preventDefault();
        this.isOpen() ? this.moveHighlight(1) : this.open();
        break;
      case 'ArrowUp':
        event.preventDefault();
        this.isOpen() ? this.moveHighlight(-1) : this.open();
        break;
      case 'Enter': {
        if (!this.isOpen()) break;
        event.preventDefault();
        const option = this.filteredOptions()[this.highlightedIndex()];
        if (option) this.selectOption(option);
        break;
      }
      case 'Escape':
        if (!this.isOpen()) break;
        event.preventDefault();
        this.close();
        break;
    }
  }

  protected toggleOpen(): void {
    if (this.disabled) return;
    if (this.isOpen()) {
      this.close();
    } else {
      this.inputEl()?.nativeElement.focus();
    }
  }

  protected selectOption(option: SelectOption): void {
    this.selectedValue.set(option.value);
    this.onChange(option.value);
    this.onTouched();
    this.close();
  }

  private open(): void {
    if (this.disabled) return;
    this.isOpen.set(true);
    const index = this.filteredOptions().findIndex((option) => option.value === this.selectedValue());
    this.highlightedIndex.set(index >= 0 ? index : 0);
  }

  private close(): void {
    this.isOpen.set(false);
    this.highlightedIndex.set(-1);
  }

  private moveHighlight(delta: number): void {
    const count = this.filteredOptions().length;
    if (count === 0) return;
    const current = this.highlightedIndex();
    const next = current < 0 ? (delta > 0 ? 0 : count - 1) : Math.min(Math.max(current + delta, 0), count - 1);
    this.highlightedIndex.set(next);
  }
}
