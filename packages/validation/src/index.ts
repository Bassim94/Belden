/**
 * Cross-app validation primitives shared between the API's DTOs and client-side form
 * validation, so the same rule (e.g. what counts as a valid Saudi mobile number) is never
 * defined twice and drifting. Grows module-by-module as Phase 2+ lands.
 */

const SAUDI_MOBILE_REGEX = /^(?:\+?966|0)?5\d{8}$/;

export function isValidSaudiMobile(value: string): boolean {
  return SAUDI_MOBILE_REGEX.test(value.replace(/[\s-]/g, ''));
}

export function normalizeSaudiMobile(value: string): string {
  const digits = value.replace(/[\s-]/g, '').replace(/^0/, '').replace(/^\+?966/, '');
  return `+966${digits}`;
}

export const REQUEST_NUMBER_REGEX = /^BEL-\d{4}-\d{6}$/;

export const PASSWORD_MIN_LENGTH = 10;

export function isStrongPassword(value: string): boolean {
  return (
    value.length >= PASSWORD_MIN_LENGTH &&
    /[a-z]/.test(value) &&
    /[A-Z]/.test(value) &&
    /[0-9]/.test(value)
  );
}
