import { TestBed } from '@angular/core/testing';
import { describe, expect, it, vi } from 'vitest';
import { SelectComponent } from './select';

describe('SelectComponent', () => {
  async function setup() {
    await TestBed.configureTestingModule({ imports: [SelectComponent] }).compileComponents();
    const fixture = TestBed.createComponent(SelectComponent);
    fixture.detectChanges();
    return fixture;
  }

  function input(fixture: ReturnType<typeof TestBed.createComponent>): HTMLInputElement {
    return fixture.nativeElement.querySelector('input');
  }

  function optionLabels(fixture: ReturnType<typeof TestBed.createComponent>): string[] {
    return Array.from(fixture.nativeElement.querySelectorAll('.app-combobox__option') as NodeListOf<HTMLElement>).map(
      (el) => el.textContent?.trim() ?? '',
    );
  }

  it('renders a hint when provided, and omits it otherwise', async () => {
    const fixture = await setup();

    expect(fixture.nativeElement.querySelector('.app-field__hint')).toBeNull();

    fixture.componentRef.setInput('hint', 'Why this field matters');
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('.app-field__hint')?.textContent).toBe('Why this field matters');
  });

  it('renders a value written programmatically (e.g. prefilling an edit form) as the matching option label', async () => {
    const fixture = await setup();
    fixture.componentRef.setInput('options', [
      { value: 'IN', label: 'India' },
      { value: 'US', label: 'United States' },
    ]);
    fixture.detectChanges();

    fixture.componentInstance.writeValue('US');
    fixture.detectChanges();

    expect(input(fixture).value).toBe('United States');
  });

  it('renders a value written before the very first change detection pass once its options render, rather than staying blank', async () => {
    await TestBed.configureTestingModule({ imports: [SelectComponent] }).compileComponents();
    const fixture = TestBed.createComponent(SelectComponent);

    // Both arrive before this component has ever rendered its @for option list - the exact
    // ordering a formControlName/[formGroup] setup produces for a FormControl built with a
    // non-empty initial value.
    fixture.componentRef.setInput('options', [
      { value: '1200', label: '1200' },
      { value: '9600', label: '9600' },
    ]);
    fixture.componentInstance.writeValue('9600');
    fixture.detectChanges();
    await fixture.whenStable();

    expect(input(fixture).value).toBe('9600');
  });

  it('shows every option until the typed query reaches 3 characters, then filters by label', async () => {
    const fixture = await setup();
    fixture.componentRef.setInput('options', [
      { value: 'IN', label: 'India' },
      { value: 'US', label: 'United States' },
      { value: 'UK', label: 'United Kingdom' },
    ]);
    fixture.detectChanges();

    const field = input(fixture);
    field.dispatchEvent(new Event('focus'));
    fixture.detectChanges();
    expect(optionLabels(fixture)).toEqual(['India', 'United States', 'United Kingdom']);

    field.value = 'un';
    field.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    expect(optionLabels(fixture)).toEqual(['India', 'United States', 'United Kingdom']);

    field.value = 'uni';
    field.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    expect(optionLabels(fixture)).toEqual(['United States', 'United Kingdom']);

    field.value = 'king';
    field.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    expect(optionLabels(fixture)).toEqual(['United Kingdom']);
  });

  it('calls onChange and closes the listbox when an option is clicked, and reverts the displayed text on blur without a pick', async () => {
    const fixture = await setup();
    fixture.componentRef.setInput('options', [
      { value: 'IN', label: 'India' },
      { value: 'US', label: 'United States' },
    ]);
    fixture.detectChanges();
    const onChange = vi.fn();
    fixture.componentInstance.registerOnChange(onChange);

    const field = input(fixture);
    field.dispatchEvent(new Event('focus'));
    fixture.detectChanges();

    const option = fixture.nativeElement.querySelector('.app-combobox__option') as HTMLElement;
    option.click();
    fixture.detectChanges();

    expect(onChange).toHaveBeenCalledWith('IN');
    expect(field.value).toBe('India');
    expect(fixture.nativeElement.querySelector('.app-combobox__listbox')).toBeNull();

    field.dispatchEvent(new Event('focus'));
    field.value = 'something not in the list';
    field.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    field.dispatchEvent(new Event('blur'));
    fixture.detectChanges();

    expect(field.value).toBe('India');
    expect(onChange).toHaveBeenCalledTimes(1);
  });
});
