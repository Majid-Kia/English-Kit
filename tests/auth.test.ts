import { describe, expect, it } from 'vitest';
import { checkLogin } from '../src/lib/auth';

describe('checkLogin', () => {
  it('accepts the right pair, in Latin, Persian or Arabic digits', () => {
    expect(checkLogin('14', '13')).toBe(true);
    expect(checkLogin(' ۱۴ ', '۱۳')).toBe(true);
    expect(checkLogin('١٤', '١٣')).toBe(true);
  });

  it('rejects anything else', () => {
    expect(checkLogin('13', '14')).toBe(false);
    expect(checkLogin('14', '')).toBe(false);
    expect(checkLogin('', '')).toBe(false);
  });
});
