export type BillingCycle = 'monthly' | 'yearly';

/**
 * What Pro costs, in minor units. Single source of truth for both the marketing
 * page and the checkout route so a displayed price can never drift from the
 * charged one.
 *
 * Client-safe: no node built-ins here. `lib/payments/razorpay.ts` re-exports it.
 */
export const PRO_PRICES = {
  monthly: { amount: 100, currency: 'USD', display: '$1', label: '$1/month' },
  yearly: { amount: 7000, currency: 'USD', display: '$70', label: '$70/year' },
} as const;
