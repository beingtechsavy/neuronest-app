import { describe, expect, it } from 'vitest';
import { formatMoney, minorUnitDigits } from '@/lib/formatMoney';

describe('formatMoney', () => {
  it('formats USD minor units', () => {
    expect(formatMoney(700, 'USD')).toBe('$7.00');
    expect(formatMoney(11414, 'USD')).toBe('$114.14');
  });

  it('formats the presentment currency a Dodo payment arrives in', () => {
    expect(formatMoney(11414, 'INR')).toBe('₹114.14');
    expect(formatMoney(650, 'EUR')).toBe('€6.50');
  });

  it('drops the decimals when asked, for the supporters wall', () => {
    expect(formatMoney(700, 'USD', { decimals: 0 })).toBe('$7');
    expect(formatMoney(11414, 'INR', { decimals: 0 })).toBe('₹114');
  });

  it('respects zero-decimal currencies', () => {
    expect(minorUnitDigits('JPY')).toBe(0);
    expect(formatMoney(500, 'JPY')).toBe('¥500');
  });

  it('states an unknown three-letter code rather than inventing a symbol', () => {
    // Intl separates the code from the amount with a non-breaking space.
    expect(formatMoney(100, 'ZZZ').replace(/ /g, ' ')).toBe('ZZZ 1.00');
  });

  it('falls back to a plain label when the code is not a valid currency', () => {
    expect(formatMoney(100, 'ZZ')).toBe('1.00 ZZ');
  });
});
