import { TestBed } from '@angular/core/testing';
import { describe, expect, it, vi } from 'vitest';
import { TextInputComponent } from './text-input';

describe('TextInputComponent', () => {
  async function setup() {
    await TestBed.configureTestingModule({ imports: [TextInputComponent] }).compileComponents();
    const fixture = TestBed.createComponent(TextInputComponent);
    fixture.detectChanges();
    return fixture;
  }

  function typeInto(fixture: ReturnType<typeof TestBed.createComponent<TextInputComponent>>, text: string) {
    const input: HTMLInputElement = fixture.nativeElement.querySelector('input');
    input.value = text;
    input.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    return input;
  }

  it('passes typed text through unchanged by default', async () => {
    const fixture = await setup();
    const onChange = vi.fn();
    fixture.componentInstance.registerOnChange(onChange);

    const input = typeInto(fixture, 'abc123!');

    expect(input.value).toBe('abc123!');
    expect(onChange).toHaveBeenCalledWith('abc123!');
  });

  it('renders a hint when provided, and omits it otherwise', async () => {
    const fixture = await setup();

    expect(fixture.nativeElement.querySelector('.app-field__hint')).toBeNull();

    fixture.componentRef.setInput('hint', 'Why this field matters');
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('.app-field__hint')?.textContent).toBe('Why this field matters');
  });

  it('strips non-digit characters as they are typed when digitsOnly is set', async () => {
    const fixture = await setup();
    fixture.componentRef.setInput('digitsOnly', true);
    fixture.detectChanges();
    const onChange = vi.fn();
    fixture.componentInstance.registerOnChange(onChange);

    const input = typeInto(fixture, 'a4b1c5d5d5e5');

    expect(input.value).toBe('415555');
    expect(onChange).toHaveBeenCalledWith('415555');
  });

  it('renders a value written programmatically (e.g. prefilling an edit form) into the native input, not just its own internal field', async () => {
    const fixture = await setup();

    fixture.componentInstance.writeValue('Plot 12, Industrial Estate');
    fixture.detectChanges();

    const input: HTMLInputElement = fixture.nativeElement.querySelector('input');
    expect(input.value).toBe('Plot 12, Industrial Estate');
  });

  it('silently drops characters that do not match charPattern as they are typed', async () => {
    const fixture = await setup();
    fixture.componentRef.setInput('charPattern', /[A-Za-z0-9-]/);
    fixture.detectChanges();
    const onChange = vi.fn();
    fixture.componentInstance.registerOnChange(onChange);

    const input = typeInto(fixture, 'ABC-123$%$%');

    expect(input.value).toBe('ABC-123');
    expect(onChange).toHaveBeenCalledWith('ABC-123');
  });

  it('uppercases typed text when uppercase is set', async () => {
    const fixture = await setup();
    fixture.componentRef.setInput('uppercase', true);
    fixture.detectChanges();
    const onChange = vi.fn();
    fixture.componentInstance.registerOnChange(onChange);

    const input = typeInto(fixture, 'abc-123');

    expect(input.value).toBe('ABC-123');
    expect(onChange).toHaveBeenCalledWith('ABC-123');
  });

  it('shows a live character counter when maxLength is set, and omits it otherwise', async () => {
    const fixture = await setup();

    expect(fixture.nativeElement.querySelector('.app-field__counter')).toBeNull();

    fixture.componentRef.setInput('maxLength', 20);
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('.app-field__counter')?.textContent).toBe('0 / 20');

    typeInto(fixture, 'hello');

    expect(fixture.nativeElement.querySelector('.app-field__counter')?.textContent).toBe('5 / 20');
  });
});
