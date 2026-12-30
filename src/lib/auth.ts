/**
 * A casual gate, not security: these values ship in the public JavaScript bundle
 * and practice data stays readable to anyone with access to this browser.
 */
const USER = '14';
const PASS = '13';
const KEY = 'coach-signed-in';

/** Persian and Arabic keyboards type ۱۴ / ١٤ for 14. */
const normalize = (s: string) =>
  s
    .trim()
    .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x06f0))
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660));

export function checkLogin(user: string, pass: string): boolean {
  return normalize(user) === USER && normalize(pass) === PASS;
}

export function isSignedIn(): boolean {
  try {
    return localStorage.getItem(KEY) === '1';
  } catch {
    return false;
  }
}

export function rememberSignIn(): void {
  try {
    localStorage.setItem(KEY, '1');
  } catch {
    // Storage blocked: the sign-in lasts until this page closes.
  }
}
