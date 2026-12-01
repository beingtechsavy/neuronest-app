import crypto from 'node:crypto';
import { afterEach, describe, expect, it } from 'vitest';
import {
  amountMatches,
  extractCustomerId,
  extractMetadataUserId,
  mapSubscriptionEventToStatus,
  redactDodoPayload,
  validateSubscriptionPrice,
  verifyDodoWebhookSignature,
} from '@/lib/payments/dodo';
import { PRO_PRICES } from '@/lib/payments/prices';

const MONTHLY = PRO_PRICES.monthly.amount;

const KEY = Buffer.from('neuronest-test-webhook-key');
const SECRET = `whsec_${KEY.toString('base64')}`;
const NOW = 1_800_000_000;

function sign(id: string, timestamp: string, body: string, key = KEY): string {
  return crypto.createHmac('sha256', key).update(`${id}.${timestamp}.${body}`).digest('base64');
}

describe('Dodo webhook signature', () => {
  const body = JSON.stringify({ type: 'subscription.active', data: { subscription_id: 'sub_1' } });
  const id = 'msg_123';
  const timestamp = String(NOW);

  it('accepts a correctly signed body', () => {
    const result = verifyDodoWebhookSignature(
      body,
      { id, timestamp, signature: `v1,${sign(id, timestamp, body)}` },
      SECRET,
      NOW,
    );
    expect(result.ok).toBe(true);
  });

  it('accepts when one of several signatures matches', () => {
    const signature = `v1,${sign(id, timestamp, body, Buffer.from('other'))} v1,${sign(id, timestamp, body)}`;
    expect(
      verifyDodoWebhookSignature(body, { id, timestamp, signature }, SECRET, NOW).ok,
    ).toBe(true);
  });

  it('rejects a tampered body', () => {
    const signature = `v1,${sign(id, timestamp, body)}`;
    const result = verifyDodoWebhookSignature(
      body.replace('sub_1', 'sub_2'),
      { id, timestamp, signature },
      SECRET,
      NOW,
    );
    expect(result.ok).toBe(false);
    expect(result.reason).toBe('signature mismatch');
  });

  it('rejects a timestamp outside the replay window', () => {
    const signature = `v1,${sign(id, timestamp, body)}`;
    const result = verifyDodoWebhookSignature(
      body,
      { id, timestamp, signature },
      SECRET,
      NOW + 600,
    );
    expect(result.ok).toBe(false);
    expect(result.reason).toMatch(/replay/);
  });

  it('rejects when headers are missing or the secret is unset', () => {
    expect(verifyDodoWebhookSignature(body, { id, timestamp, signature: null }, SECRET, NOW).ok).toBe(false);
    expect(verifyDodoWebhookSignature(body, { id, timestamp, signature: 'v1,x' }, '', NOW).ok).toBe(false);
  });
});

describe('Dodo customer resolution', () => {
  it('finds the customer id in every shape the payload takes', () => {
    expect(extractCustomerId({ customer_id: 'cus_1' })).toBe('cus_1');
    expect(extractCustomerId({ customer: { customer_id: 'cus_2' } })).toBe('cus_2');
    expect(extractCustomerId({ customer: { id: 'cus_3' } })).toBe('cus_3');
    expect(extractCustomerId({ customer: 'cus_4' })).toBe('cus_4');
    expect(extractCustomerId({})).toBeNull();
    expect(extractCustomerId(null)).toBeNull();
  });

  it('reads the Supabase user id from metadata when Dodo echoes it', () => {
    expect(extractMetadataUserId({ metadata: { supabase_user_id: 'user-1' } })).toBe('user-1');
    expect(extractMetadataUserId({ metadata: {} })).toBeNull();
    expect(extractMetadataUserId({})).toBeNull();
  });
});

describe('Dodo event to access state', () => {
  it('keeps access through a grace period', () => {
    expect(mapSubscriptionEventToStatus('subscription.past_due')).toBe('active');
  });

  it('grants access on activation and renewal', () => {
    expect(mapSubscriptionEventToStatus('subscription.active')).toBe('active');
    expect(mapSubscriptionEventToStatus('subscription.renewed')).toBe('active');
    expect(mapSubscriptionEventToStatus('subscription.plan_changed')).toBe('active');
  });

  it('removes access when the term ends or the account is held', () => {
    expect(mapSubscriptionEventToStatus('subscription.on_hold')).toBe('cancelled');
    expect(mapSubscriptionEventToStatus('subscription.cancelled')).toBe('cancelled');
    expect(mapSubscriptionEventToStatus('subscription.expired')).toBe('cancelled');
    expect(mapSubscriptionEventToStatus('subscription.failed')).toBe('cancelled');
  });

  it('ignores unrelated events', () => {
    expect(mapSubscriptionEventToStatus('payment.succeeded')).toBeNull();
    expect(mapSubscriptionEventToStatus('refund.succeeded')).toBeNull();
  });
});

describe('Dodo price validation', () => {
  afterEach(() => {
    delete process.env.DODO_PRODUCT_PRO_MONTHLY;
    delete process.env.DODO_PRODUCT_PRO_YEARLY;
  });

  function configure() {
    process.env.DODO_PRODUCT_PRO_MONTHLY = 'pdt_monthly';
    process.env.DODO_PRODUCT_PRO_YEARLY = 'pdt_yearly';
  }

  it('accepts the configured monthly product at its price', () => {
    configure();
    expect(
      validateSubscriptionPrice({
        product_id: 'pdt_monthly',
        recurring_pre_tax_amount: MONTHLY,
        currency: 'USD',
      }),
    ).toEqual({ ok: true, cycle: 'monthly' });
  });

  it('accepts a major-unit amount from the same product', () => {
    configure();
    expect(amountMatches(MONTHLY / 100, MONTHLY)).toBe(true);
    expect(amountMatches(MONTHLY, MONTHLY)).toBe(true);
    expect(amountMatches(String(MONTHLY), MONTHLY)).toBe(true);
  });

  it('accepts a subscription payload that omits the amount', () => {
    configure();
    expect(validateSubscriptionPrice({ product_id: 'pdt_monthly' })).toEqual({
      ok: true,
      cycle: 'monthly',
    });
  });

  it('rejects an unknown product', () => {
    configure();
    expect(
      validateSubscriptionPrice({ product_id: 'pdt_other', recurring_pre_tax_amount: MONTHLY }).ok,
    ).toBe(false);
  });

  it('accepts a tax-inclusive total above the list price', () => {
    configure();
    // $1.00 list price with 18% Indian GST reported as 118 minor units.
    expect(
      validateSubscriptionPrice({
        product_id: 'pdt_monthly',
        recurring_pre_tax_amount: Math.round(MONTHLY * 1.18),
      }).ok,
    ).toBe(true);
  });

  it('accepts an existing subscription priced before a price change', () => {
    configure();
    // Sold at $1, list price has since moved to $7. Renewal must still work.
    expect(
      validateSubscriptionPrice({
        product_id: 'pdt_monthly',
        recurring_pre_tax_amount: 100,
      }).ok,
    ).toBe(true);
  });

  it('accepts a fully discounted subscription at zero', () => {
    configure();
    // Campus codes are 100% off; the product id is what grants access.
    expect(
      validateSubscriptionPrice({
        product_id: 'pdt_monthly',
        recurring_pre_tax_amount: 0,
      }).ok,
    ).toBe(true);
  });

  it('rejects an invalid amount or a mismatched currency', () => {
    configure();
    expect(
      validateSubscriptionPrice({
        product_id: 'pdt_monthly',
        recurring_pre_tax_amount: -100,
      }).ok,
    ).toBe(false);
    expect(
      validateSubscriptionPrice({
        product_id: 'pdt_monthly',
        recurring_pre_tax_amount: MONTHLY,
        currency: 'INR',
      }).ok,
    ).toBe(false);
  });
});

describe('Dodo payload redaction', () => {
  it('drops payer contact details but keeps ids and amounts', () => {
    const redacted = redactDodoPayload({
      type: 'payment.succeeded',
      data: {
        payment_id: 'pay_1',
        total_amount: 700,
        email: 'someone@example.com',
        customer: { customer_id: 'cus_1', email: 'someone@example.com', name: 'Someone' },
        billing_address: { city: 'Pune' },
      },
    }) as Record<string, Record<string, unknown>>;

    expect(redacted.data.payment_id).toBe('pay_1');
    expect(redacted.data.total_amount).toBe(700);
    expect(redacted.data.email).toBeUndefined();
    expect(redacted.data.billing_address).toBeUndefined();
    expect(redacted.data.customer).toEqual({ customer_id: 'cus_1' });
  });
});
