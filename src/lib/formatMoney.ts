/**
 * Formats an amount held in a currency's minor units.
 *
 * Dodo charges in the buyer's presentment currency, so a $1 product bought with
 * an Indian card arrives as 11414 INR, not 100 USD. The stored number is right;
 * this makes the label match it.
 *
 * Client-safe: no node built-ins, so the wall and the webhook share it.
 */

const ZERO_DECIMAL = new Set(['JPY', 'KRW', 'VND', 'CLP', 'ISK', 'HUF']);
const THREE_DECIMAL = new Set(['BHD', 'KWD', 'OMR', 'JOD', 'TND']);

export function minorUnitDigits(currency: string): number {
  const code = (currency || 'USD').toUpperCase();
  if (ZERO_DECIMAL.has(code)) return 0;
  if (THREE_DECIMAL.has(code)) return 3;
  return 2;
}

export function formatMoney(
  minorUnits: number,
  currency: string,
  options: { decimals?: number } = {},
): string {
  const code = (currency || 'USD').toUpperCase();
  const digits = options.decimals ?? minorUnitDigits(code);
  const value = (Number.isFinite(minorUnits) ? minorUnits : 0) / 10 ** minorUnitDigits(code);

  try {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: code,
      minimumFractionDigits: digits,
      maximumFractionDigits: digits,
    }).format(value);
  } catch {
    // Unknown currency code: state it plainly rather than guessing a symbol.
    return `${value.toFixed(digits)} ${code}`;
  }
}
