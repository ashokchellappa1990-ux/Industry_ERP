import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import { SelectComponent } from './select';

describe('SelectComponent', () => {
  async function setup() {
    await TestBed.configureTestingModule({ imports: [SelectComponent] }).compileComponents();
    const fixture = TestBed.createComponent(SelectComponent);
    fixture.detectChanges();
    return fixture;
  }

  it('renders a hint when provided, and omits it otherwise', async () => {
    const fixture = await setup();

    expect(fixture.nativeElement.querySelector('.app-field__hint')).toBeNull();

    fixture.componentRef.setInput('hint', 'Why this field matters');
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('.app-field__hint')?.textContent).toBe('Why this field matters');
  });

  it('renders a value written programmatically (e.g. prefilling an edit form) into the native select, not just its own internal field', async () => {
    const fixture = await setup();
    fixture.componentRef.setInput('options', [
      { value: 'IN', label: 'India' },
      { value: 'US', label: 'United States' },
    ]);
    fixture.detectChanges();

    fixture.componentInstance.writeValue('US');
    fixture.detectChanges();

    const select: HTMLSelectElement = fixture.nativeElement.querySelector('select');
    expect(select.value).toBe('US');
  });

  it('renders a value written before the very first change detection pass (e.g. a FormControl constructed with a real initial value) once its options render, rather than sticking on the first option', async () => {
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

    const select: HTMLSelectElement = fixture.nativeElement.querySelector('select');
    expect(select.value).toBe('9600');
  });
});
