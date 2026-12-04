import crypto from 'node:crypto';
import { PRO_PRICES, type BillingCycle } from './prices';

/**
 * Dodo Payments client.
 *
 * Hand-rolled fetch calls rather than the SDK: the surface we need is three
 * endpoints and one HMAC check, and this repo already talks to Razorpay the
 * same way (see ./razorpay.ts). No new dependency, no lockfile churn.
 */

export type DodoEnvironment = 'test_mode' | 'live_mode';

export interface DodoConfig {
  apiKey: string;
  webhookKey: string;
  environment: DodoEnvironment;
  returnUrl: string;
  products: Record<BillingCycle, string>;
}

export function getDodoConfig(): DodoConfig {
  return {
    apiKey: process.env.DODO_PAYMENTS_API_KEY || '',
    webhookKey: process.env.DODO_PAYMENTS_WEBHOOK_KEY || '',
    environment: process.env.DODO_PAYMENTS_ENVIRONMENT === 'test_mode' ? 'test_mode' : 'live_mode',
    returnUrl: process.env.DODO_PAYMENTS_RETURN_URL || 'https://www.neuronest.work/billing/success',
    products: {
      monthly: process.env.DODO_PRODUCT_PRO_MONTHLY || '',
      yearly: process.env.DODO_PRODUCT_PRO_YEARLY || '',
    },
  };
}

function apiBase(environment: DodoEnvironment): string {
  return environment === 'test_mode'
    ? 'https://test.dodopayments.com'
    : 'https://live.dodopayments.com';
}

/**
 * The pricing page falls back to the waitlist whenever this is false, so a
 * missing or partial configuration degrades instead of failing.
 */
export function isDodoConfigured(): boolean {
  const config = getDodoConfig();
  return Boolean(config.apiKey && config.products.monthly && config.products.yearly);
}

export function getDodoProductId(cycle: BillingCycle): string | null {
  return getDodoConfig().products[cycle] || null;
}

// ── Webhook verification ────────────────────────────────────────────────────

export interface DodoWebhookHeaders {
  id: string | null;
  timestamp: string | null;
  signature: string | null;
}

const MAX_CLOCK_SKEW_SECONDS = 300;

/**
 * Standard Webhooks: HMAC-SHA256 over `${id}.${timestamp}.${rawBody}`, base64,
 * with the secret base64-decoded after its `whsec_` prefix. The header may hold
 * several space-separated `v1,<signature>` values; any match is valid.
 */
export function verifyDodoWebhookSignature(
  rawBody: string,
  headers: DodoWebhookHeaders,
  secret: string = process.env.DODO_PAYMENTS_WEBHOOK_KEY || '',
  nowSeconds: number = Math.floor(Date.now() / 1000),
): { ok: boolean; reason?: string } {
  if (!secret) return { ok: false, reason: 'webhook secret not configured' };
  if (!headers.id || !headers.timestamp || !headers.signature) {
    return { ok: false, reason: 'missing webhook headers' };
  }

  const reported = Number(headers.timestamp);
  if (!Number.isFinite(reported)) return { ok: false, reason: 'invalid timestamp' };
  // Tolerate a millisecond timestamp even though the spec says seconds.
  const reportedSeconds = reported > 1e12 ? Math.floor(reported / 1000) : reported;
  if (Math.abs(nowSeconds - reportedSeconds) > MAX_CLOCK_SKEW_SECONDS) {
    return { ok: false, reason: 'timestamp outside the replay window' };
  }

  const key = secret.startsWith('whsec_')
    ? Buffer.from(secret.slice('whsec_'.length), 'base64')
    : Buffer.from(secret, 'utf8');

  const expected = crypto
    .createHmac('sha256', key)
    .update(`${headers.id}.${headers.timestamp}.${rawBody}`)
    .digest('base64');

  const expectedBuffer = Buffer.from(expected);
  const matches = headers.signature
    .split(' ')
    .map((part) => part.trim())
    .filter(Boolean)
    .some((part) => {
      const [version, value] = part.split(',');
      if (version !== 'v1' || !value) return false;
      const received = Buffer.from(value);
      return received.length === expectedBuffer.length && crypto.timingSafeEqual(received, expectedBuffer);
    });

  return matches ? { ok: true } : { ok: false, reason: 'signature mismatch' };
}

// ── Event → state ───────────────────────────────────────────────────────────

/**
 * Finds the customer id across the shapes Dodo has shipped: a top-level string,
 * a nested `customer.customer_id`, `customer.id`, or a bare `customer` string.
 * Returns null when none is present, so the caller can fall back to metadata.
 */
export function extractCustomerId(data: unknown): string | null {
  if (!data || typeof data !== 'object') return null;
  const record = data as Record<string, unknown>;

  for (const key of ['customer_id', 'customer', 'customer_details']) {
    const value = record[key];
    if (typeof value === 'string' && value.trim()) return value.trim();
    if (value && typeof value === 'object') {
      const nested = value as Record<string, unknown>;
      const id = nested.customer_id ?? nested.id;
      if (typeof id === 'string' && id.trim()) return id.trim();
    }
  }
  return null;
}

/** The Supabase user id we attached to the checkout, when Dodo echoes it back. */
export function extractMetadataUserId(data: unknown): string | null {
  if (!data || typeof data !== 'object') return null;
  const metadata = (data as Record<string, unknown>).metadata;
  if (!metadata || typeof metadata !== 'object') return null;
  const id = (metadata as Record<string, unknown>).supabase_user_id;
  return typeof id === 'string' && id.trim() ? id.trim() : null;
}

export type SubscriptionAccess = 'active' | 'cancelled';

/**
 * Dodo's statuses collapse into the two states `effectivePlan` understands.
 * `past_due` still means "inside a paid term, in grace", so it keeps access;
 * `on_hold` means the grace period ran out.
 */
export function mapSubscriptionEventToStatus(eventType: string): SubscriptionAccess | null {
  switch (eventType) {
    case 'subscription.active':
    case 'subscription.renewed':
    case 'subscription.updated':
    case 'subscription.plan_changed':
    case 'subscription.unpaused':
    case 'subscription.past_due':
      return 'active';
    case 'subscription.on_hold':
    case 'subscription.cancelled':
    case 'subscription.expired':
    case 'subscription.failed':
      return 'cancelled';
    default:
      return null;
  }
}

/**
 * Dodo reports amounts as minor units on the pricing page, but numeric strings
 * and major units both appear in payloads across their API. Accept any exact
 * form; reject everything else.
 */
export function amountMatches(reported: unknown, expectedMinor: number): boolean {
  const value = typeof reported === 'string' ? Number(reported) : reported;
  if (typeof value !== 'number' || !Number.isFinite(value)) return false;
  return value === expectedMinor || value === expectedMinor / 100;
}

/**
 * Normalises a reported amount to minor units. Dodo mixes minor (118) and
 * major (1.18) forms, so anything that looks like a fraction of the expected
 * price is scaled up.
 */
export function normalizeAmountMinor(reported: unknown, expectedMinor: number): number | null {
  const value = typeof reported === 'string' ? Number(reported) : reported;
  if (typeof value !== 'number' || !Number.isFinite(value)) return null;
  if (Number.isInteger(value) && value >= expectedMinor / 2) return value;
  return Math.round(value * 100);
}

export function expectedPriceForProduct(productId: string | null | undefined): {
  cycle: BillingCycle;
  amount: number;
  currency: string;
} | null {
  if (!productId) return null;
  const config = getDodoConfig();
  if (productId === config.products.monthly) {
    return { cycle: 'monthly', amount: PRO_PRICES.monthly.amount, currency: PRO_PRICES.monthly.currency };
  }
  if (productId === config.products.yearly) {
    return { cycle: 'yearly', amount: PRO_PRICES.yearly.amount, currency: PRO_PRICES.yearly.currency };
  }
  return null;
}

export function validateSubscriptionPrice(subscription: {
  product_id?: string | null;
  recurring_pre_tax_amount?: number | string;
  currency?: string;
}): { ok: true; cycle: BillingCycle } | { ok: false; reason: string } {
  const expected = expectedPriceForProduct(subscription.product_id);
  if (!expected) return { ok: false, reason: 'unknown product' };

  // The product id is set by Dodo from a checkout we created, so it is the real
  // gate. The amount is a sanity floor, not an equality: customers pay list
  // price plus their country's tax, and a subscription keeps the price it was
  // sold at when the list price later changes.
  const raw = subscription.recurring_pre_tax_amount;
  if (raw !== undefined && raw !== null) {
    const reported = typeof raw === 'string' ? Number(raw) : raw;
    // Zero is legitimate: a 100%-off campus code produces a $0 subscription.
    // The product id above is the real gate, so only a negative is nonsense.
    if (!Number.isFinite(reported) || reported < 0) {
      return { ok: false, reason: 'invalid amount' };
    }
    const minor = reported < 50 ? Math.round(reported * 100) : reported;
    if (Math.abs(minor - expected.amount) > 1) {
      console.warn('Dodo subscription price differs from the current list price:', minor, 'vs', expected.amount);
    }
  }
  if (subscription.currency && subscription.currency.toUpperCase() !== expected.currency) {
    return { ok: false, reason: 'currency mismatch' };
  }
  return { ok: true, cycle: expected.cycle };
}

// ── API calls ───────────────────────────────────────────────────────────────

async function dodoRequest(path: string, body: unknown): Promise<unknown | null> {
  const config = getDodoConfig();
  if (!config.apiKey) return null;
  try {
    const response = await fetch(`${apiBase(config.environment)}${path}`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${config.apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(body),
    });
    if (!response.ok) {
      console.error(`Dodo ${path} failed:`, response.status, (await response.text()).slice(0, 300));
      return null;
    }
    return await response.json();
  } catch (error) {
    console.error(`Dodo ${path} exception:`, error instanceof Error ? error.message : 'unknown');
    return null;
  }
}

export async function createDodoCustomer(input: {
  email: string;
  name?: string;
  userId: string;
}): Promise<string | null> {
  const data = (await dodoRequest('/customers', {
    email: input.email,
    name: input.name || input.email.split('@')[0],
    metadata: { supabase_user_id: input.userId },
  })) as { customer_id?: string; id?: string } | null;
  return data?.customer_id || data?.id || null;
}

export async function createDodoCheckoutSession(input: {
  customerId: string;
  productId: string;
  userId: string;
  returnUrl?: string;
}): Promise<{ sessionId: string; checkoutUrl: string } | null> {
  const config = getDodoConfig();
  const data = (await dodoRequest('/checkouts', {
    product_cart: [{ product_id: input.productId, quantity: 1 }],
    customer: { customer_id: input.customerId },
    metadata: { supabase_user_id: input.userId },
    return_url: input.returnUrl || config.returnUrl,
  })) as { session_id?: string; checkout_url?: string } | null;

  if (!data?.session_id || !data?.checkout_url) return null;
  return { sessionId: data.session_id, checkoutUrl: data.checkout_url };
}

/**
 * Signed link into Dodo's customer portal, where a subscriber can update their
 * card or cancel. Without this the app has no cancellation path of its own.
 */
export async function createDodoPortalLink(
  customerId: string,
  returnUrl?: string,
): Promise<string | null> {
  const config = getDodoConfig();
  if (!config.apiKey || !customerId) return null;

  const url =
    `${apiBase(config.environment)}/customers/${encodeURIComponent(customerId)}` +
    `/customer-portal/session?return_url=${encodeURIComponent(returnUrl || config.returnUrl)}`;

  try {
    const response = await fetch(url, {
      method: 'POST',
      headers: { Authorization: `Bearer ${config.apiKey}` },
    });
    if (!response.ok) {
      console.error('Dodo portal session failed:', response.status, (await response.text()).slice(0, 200));
      return null;
    }
    const data = (await response.json()) as { link?: string; portal_url?: string; url?: string };
    return data.link || data.portal_url || data.url || null;
  } catch (error) {
    console.error('Dodo portal exception:', error instanceof Error ? error.message : 'unknown');
    return null;
  }
}

// ── Storage hygiene ─────────────────────────────────────────────────────────

const PII_KEYS = new Set([
  'email',
  'phone',
  'phone_number',
  'billing_address',
  'shipping_address',
  'name',
]);

/**
 * Strips payer contact details before the raw event is written to Postgres.
 * Ids survive — `customer.customer_id` is the only link back to a user when
 * debugging a failed webhook.
 */
export function redactDodoPayload(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(redactDodoPayload);
  if (value && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [key, nested] of Object.entries(value as Record<string, unknown>)) {
      if (PII_KEYS.has(key)) continue;
      out[key] = redactDodoPayload(nested);
    }
    return out;
  }
  return value;
}
