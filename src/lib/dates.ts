/**
 * Local calendar dates as `YYYY-MM-DD` strings.
 * Everything is derived from the device's own calendar (local getters);
 * no timezone is ever hard-coded and no UTC conversion is applied to "today".
 */
export type ISODate = string;

const ISO_RE = /^(\d{4})-(\d{2})-(\d{2})$/;

function pad(n: number): string {
  return n < 10 ? `0${n}` : String(n);
}

export function toISO(d: Date): ISODate {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

function parts(s: ISODate): [number, number, number] {
  const m = ISO_RE.exec(s);
  if (!m) throw new Error(`Invalid date: ${s}`);
  return [Number(m[1]), Number(m[2]), Number(m[3])];
}

export function isValidISO(s: unknown): s is ISODate {
  if (typeof s !== 'string') return false;
  const m = ISO_RE.exec(s);
  if (!m) return false;
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const dt = new Date(y, mo - 1, d);
  return dt.getFullYear() === y && dt.getMonth() === mo - 1 && dt.getDate() === d;
}

/** Calendar arithmetic: the Date constructor normalises day overflow in local time. */
export function addDays(s: ISODate, n: number): ISODate {
  const [y, m, d] = parts(s);
  return toISO(new Date(y, m - 1, d + n));
}

/** Whole calendar days from `a` to `b` (positive when b is later). DST-safe. */
export function diffDays(a: ISODate, b: ISODate): number {
  const [ay, am, ad] = parts(a);
  const [by, bm, bd] = parts(b);
  return Math.round((Date.UTC(by, bm - 1, bd) - Date.UTC(ay, am - 1, ad)) / 86_400_000);
}

let override: ISODate | null = null;

/** Test tool: pretend today is another calendar date (never persisted to app data). */
export function setTodayOverride(d: ISODate | null): void {
  override = d && isValidISO(d) ? d : null;
}

export function getTodayOverride(): ISODate | null {
  return override;
}

export function today(): ISODate {
  return override ?? toISO(new Date());
}

const faDate = (() => {
  try {
    return new Intl.DateTimeFormat('fa-IR', { weekday: 'long', day: 'numeric', month: 'long' });
  } catch {
    return null;
  }
})();

export function formatFa(s: ISODate): string {
  const [y, m, d] = parts(s);
  const dt = new Date(y, m - 1, d);
  return faDate ? faDate.format(dt) : s;
}

const faNum = (() => {
  try {
    return new Intl.NumberFormat('fa-IR', { useGrouping: false });
  } catch {
    return null;
  }
})();

/** Persian digits for interface numbers. */
export function fa(n: number | string): string {
  if (typeof n === 'number') return faNum ? faNum.format(n) : String(n);
  return n.replace(/\d/g, (c) => '۰۱۲۳۴۵۶۷۸۹'[Number(c)] ?? c);
}
