// Mirrors the backend's authoritative `strongPasswordSchema`
// (backend/api-server/src/modules/identity/validators/auth.validators.ts). This copy exists only
// to give the user live feedback in the UI; the backend independently re-checks every rule and is
// the sole source of truth for whether a password is accepted.

export const PASSWORD_MIN_LENGTH = 10;
export const PASSWORD_MAX_LENGTH = 128;

export interface PasswordRuleResult {
  key: string;
  label: string;
  met: boolean;
}

export type PasswordStrengthLevel = 'empty' | 'weak' | 'fair' | 'good' | 'strong';

export interface PasswordStrengthResult {
  rules: PasswordRuleResult[];
  allRulesMet: boolean;
  level: PasswordStrengthLevel;
  levelLabel: string;
}

export function evaluatePasswordStrength(password: string): PasswordStrengthResult {
  const rules: PasswordRuleResult[] = [
    { key: 'minLength', label: `At least ${PASSWORD_MIN_LENGTH} characters`, met: password.length >= PASSWORD_MIN_LENGTH },
    { key: 'lowercase', label: 'One lowercase letter (a-z)', met: /[a-z]/.test(password) },
    { key: 'uppercase', label: 'One uppercase letter (A-Z)', met: /[A-Z]/.test(password) },
    { key: 'digit', label: 'One number (0-9)', met: /[0-9]/.test(password) },
    { key: 'special', label: 'One special character (e.g. ! @ # $ %)', met: /[^A-Za-z0-9]/.test(password) },
  ];

  const allRulesMet = rules.every((rule) => rule.met) && password.length <= PASSWORD_MAX_LENGTH;
  const metCount = rules.filter((rule) => rule.met).length;
  const lengthBonus = password.length >= 14 ? 1 : 0;
  const score = metCount + lengthBonus;

  let level: PasswordStrengthLevel;
  let levelLabel: string;
  if (password.length === 0) {
    level = 'empty';
    levelLabel = 'Enter a password';
  } else if (score <= 2) {
    level = 'weak';
    levelLabel = 'Weak';
  } else if (score === 3) {
    level = 'fair';
    levelLabel = 'Fair';
  } else if (score === 4) {
    level = 'good';
    levelLabel = 'Good';
  } else {
    level = 'strong';
    levelLabel = 'Strong';
  }

  return { rules, allRulesMet, level, levelLabel };
}
