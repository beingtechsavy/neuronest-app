import { NextRequest, NextResponse } from 'next/server';
import type { SupabaseClient } from '@supabase/supabase-js';
import { getAdminSupabase } from '@/lib/payments/entitlements';
import {
  expectedPriceForProduct,
  extractCustomerId,
  extractMetadataUserId,
  mapSubscriptionEventToStatus,
  normalizeAmountMinor,
  redactDodoPayload,
  validateSubscriptionPrice,
  verifyDodoWebhookSignature,
} from '@/lib/payments/dodo';
import { sendPaymentReceiptEmail } from '@/lib/email-service';
import { formatMoney } from '@/lib/formatMoney';

export const runtime = 'nodejs';

interface DodoEvent {
  type?: string;
  data?: {
    // subscription objects
    subscription_id?: string;
    customer_id?: string | null;
    customer?: unknown;
    metadata?: Record<string, unknown>;
    product_id?: string | null;
    status?: string;
    next_billing_date?: string | null;
    current_period_end?: string | null;
    cancel_at_next_billing_date?: boolean;
    recurring_pre_tax_amount?: number;
    currency?: string;
    // payment objects
    payment_id?: string;
    total_amount?: number;
    amount?: number;
    created_at?: string;
    id?: string;
  };
}

function eventTimeMs(request: NextRequest): number {
  const raw = Number(request.headers.get('webhook-timestamp'));
  if (!Number.isFinite(raw)) return Date.now();
  return raw > 1e12 ? Math.round(raw) : Math.round(raw * 1000);
}

async function resolveUserId(admin: SupabaseClient, customerId: string | null): Promise<string | null> {
  if (!customerId) return null;
  const { data } = await admin
    .from('profiles')
    .select('id')
    .eq('dodo_customer_id', customerId)
    .maybeSingle();
  return (data?.id as string | undefined) ?? null;
}

async function applySubscriptionEvent(
  admin: SupabaseClient,
  event: DodoEvent,
  eventMs: number,
): Promise<void> {
  const data = event.data || {};
  const access = mapSubscriptionEventToStatus(event.type || '');
  if (!access) return;

  const customerId = extractCustomerId(data);
  const subscriptionId = data.subscription_id || data.id || null;
  const userId =
    extractMetadataUserId(data) || (await resolveUserId(admin, customerId));

  if (!userId) {
    console.error('Dodo webhook: no user for customer', customerId, 'keys:', Object.keys(data).join(','));
    return;
  }

  // Fail closed: an unknown product or a mismatched amount never grants Pro.
  const price = validateSubscriptionPrice(data);
  if (!price.ok) {
    console.error('Dodo webhook rejected subscription event:', price.reason);
    return;
  }

  const { data: existing } = await admin
    .from('subscriptions')
    .select('provider_event_time, current_period_end')
    .eq('user_id', userId)
    .maybeSingle();

  const stored = Number(existing?.provider_event_time ?? 0);
  if (stored && stored > eventMs) return; // out-of-order delivery

  const periodEnd = data.next_billing_date || data.current_period_end || existing?.current_period_end || null;

  const { error } = await admin.from('subscriptions').upsert(
    {
      user_id: userId,
      plan_type: access === 'active' ? 'pro' : 'free',
      status: access,
      provider: 'dodo',
      provider_customer_id: customerId,
      provider_subscription_id: subscriptionId,
      current_period_end: periodEnd,
      cancel_at_period_end: Boolean(data.cancel_at_next_billing_date),
      provider_event_time: eventMs,
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'user_id' },
  );

  if (error) throw error;
}

async function recordPayment(
  admin: SupabaseClient,
  event: DodoEvent,
): Promise<void> {
  const data = event.data || {};
  const paymentId = data.payment_id || data.id;
  if (!paymentId) return;

  const customerId = extractCustomerId(data);
  const userId =
    extractMetadataUserId(data) || (await resolveUserId(admin, customerId));
  if (!userId) {
    console.error('Dodo webhook: payment for unknown customer', customerId);
    return;
  }

  const expected = expectedPriceForProduct(data.product_id);
  const paidMinor = normalizeAmountMinor(data.total_amount ?? data.amount, expected?.amount ?? 1);

  // The customer pays the list price plus their country's tax, and the total is
  // therefore higher than the product price. Check it as a floor so an Indian
  // 18% GST sale or an EU VAT sale still records a receipt.
  if (expected && paidMinor !== null && paidMinor + 1 < expected.amount) {
    console.error('Dodo webhook rejected payment: amount below list price');
    return;
  }

  const amount = paidMinor ?? expected?.amount ?? 0;
  const currency = (data.currency || expected?.currency || 'USD').toUpperCase();

  const { error } = await admin.from('payment_receipts').insert({
    payment_id: paymentId,
    user_id: userId,
    amount,
    currency,
    period_end: data.next_billing_date || null,
    provider: 'dodo',
  });

  // 23505 = already recorded (webhook retry or duplicate event).
  if (error) {
    if (error.code === '23505') return;
    throw error;
  }

  try {
    const { data: authUser } = await admin.auth.admin.getUserById(userId);
    const email = authUser?.user?.email;
    if (!email) return;

    const { data: profile } = await admin
      .from('profiles')
      .select('username')
      .eq('id', userId)
      .maybeSingle();

    await sendPaymentReceiptEmail(
      email,
      (profile?.username as string | undefined) || email.split('@')[0],
      'Pro',
      formatMoney(amount, currency),
      paymentId,
      new Date().toISOString(),
    );

    await admin
      .from('payment_receipts')
      .update({ email_sent_at: new Date().toISOString() })
      .eq('payment_id', paymentId);
  } catch (error) {
    // The receipt row is the durable record; email is best-effort.
    console.error('Dodo receipt email failed:', error instanceof Error ? error.message : 'unknown');
  }
}

export async function POST(request: NextRequest) {
  const rawBody = await request.text();

  const verification = verifyDodoWebhookSignature(rawBody, {
    id: request.headers.get('webhook-id'),
    timestamp: request.headers.get('webhook-timestamp'),
    signature: request.headers.get('webhook-signature'),
  });
  if (!verification.ok) {
    console.error('Dodo webhook rejected:', verification.reason);
    return NextResponse.json({ error: 'Invalid signature' }, { status: 401 });
  }

  let event: DodoEvent;
  try {
    event = JSON.parse(rawBody) as DodoEvent;
  } catch {
    return NextResponse.json({ error: 'Invalid payload' }, { status: 400 });
  }

  const admin = getAdminSupabase();
  if (!admin) return NextResponse.json({ error: 'Storage is not configured' }, { status: 503 });

  const webhookId = request.headers.get('webhook-id') as string;
  const providerEventId = `dodo_${webhookId}`;
  const eventMs = eventTimeMs(request);

  // Idempotency: the unique provider_event_id is the lock. A duplicate delivery
  // hits 23505 and is acknowledged without reprocessing.
  const { error: insertError } = await admin.from('payment_events').insert({
    provider: 'dodo',
    provider_event_id: providerEventId,
    event_type: event.type || 'unknown',
    payload: redactDodoPayload(event) as Record<string, unknown>,
  });

  if (insertError) {
    if (insertError.code === '23505') {
      return NextResponse.json({ received: true, duplicate: true });
    }
    console.error('Dodo webhook ledger insert failed:', insertError.message);
    return NextResponse.json({ error: 'Unable to record event' }, { status: 503 });
  }

  try {
    if ((event.type || '').startsWith('subscription.')) {
      await applySubscriptionEvent(admin, event, eventMs);
    } else if (event.type === 'payment.succeeded') {
      await recordPayment(admin, event);
    }
    // refund.succeeded and everything else: recorded above, no state change.
    // A refund does not revoke an already-paid term; cancellation does.

    await admin
      .from('payment_events')
      .update({ processed_at: new Date().toISOString() })
      .eq('provider_event_id', providerEventId);

    return NextResponse.json({ received: true });
  } catch (error) {
    // Remove the dedupe row so Dodo's retry can process the event again.
    await admin.from('payment_events').delete().eq('provider_event_id', providerEventId);
    console.error('Dodo webhook processing failed:', error instanceof Error ? error.message : 'unknown');
    return NextResponse.json({ error: 'Processing failed' }, { status: 500 });
  }
}
