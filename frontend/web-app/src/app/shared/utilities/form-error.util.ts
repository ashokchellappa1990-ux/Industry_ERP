import type { AbstractControl } from '@angular/forms';

export interface FieldErrorMessages {
  required?: string;
  email?: string;
  url?: string;
  pattern?: string;
  minlength?: string;
  maxlength?: string;
}

// Generic validator-to-message mapping so most fields don't need a bespoke error getter. A field
// with validation that needs a different wording per error type can still pass its own
// `messages` override; "server" and "policy" errors (set imperatively, not via a built-in
// validator) are handled the same way everywhere, so they are baked in rather than repeated.
export function fieldError(control: AbstractControl | null | undefined, messages: FieldErrorMessages = {}): string | null {
  // Keyed off touched OR dirty (not touched alone) so the message appears as soon as the user
  // starts typing, rather than waiting for them to blur the field first.
  if (!control || !(control.touched || control.dirty) || !control.invalid) return null;

  if (control.hasError('server')) return control.getError('server') as string;
  if (control.hasError('indianTaxId')) return control.getError('indianTaxId') as string;
  if (control.hasError('required')) return messages.required ?? 'This field is required';
  if (control.hasError('email')) return messages.email ?? 'Enter a valid email address';
  if (control.hasError('url') || control.hasError('pattern')) return messages.pattern ?? messages.url ?? 'Enter a valid value';
  if (control.hasError('minlength')) {
    const requiredLength = (control.getError('minlength') as { requiredLength: number }).requiredLength;
    return messages.minlength ?? `Must be at least ${requiredLength} characters long`;
  }
  if (control.hasError('maxlength')) {
    const requiredLength = (control.getError('maxlength') as { requiredLength: number }).requiredLength;
    return messages.maxlength ?? `Must be at most ${requiredLength} characters long`;
  }

  return null;
}
