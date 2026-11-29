import { NextRequest, NextResponse } from 'next/server';
import { getAuthenticatedUser } from '@/lib/serverAuth';
import { checkRateLimit } from '@/lib/serverRateLimit';
import { getAdminSupabase } from '@/lib/payments/entitlements';
import {
  createDodoCheckoutSession,
  createDodoCustomer,
  getDodoProductId,
  isDodoConfigured,
} from '@/lib/payments/dodo';
import { PRO_PRICES, type BillingCycle } from '@/lib/payments/prices';

export const runtime = 'nodejs';

/**
 * Starts a Pro checkout on Dodo. The browser gets a hosted checkout URL and
 * leaves our origin entirely, so no payment key or card field ever reaches the
 * client. Nothing is granted here: the webhook is the only writer of the
 * subscription.
 */
export async function POST(request: NextRequest) {
  const rate = checkRateLimit(request, 'dodo-checkout', 10, 60_000);
  if (!rate.allowed) {
    return NextResponse.json({ error: 'Too many checkout attempts' }, { status: 429 });
  }

  const user = await getAuthenticatedUser(request);
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  if (!isDodoConfigured()) {
    return NextResponse.json({ error: 'Pro checkout is not open yet' }, { status: 503 });
  }

  const admin = getAdminSupabase();
  if (!admin) {
    return NextResponse.json({ error: 'Payment storage is not configured' }, { status: 503 });
  }

  if (!user.email) {
    return NextResponse.json({ error: 'Your account needs an email address before checkout' }, { status: 400 });
  }

  try {
    const body = (await request.json()) as { billingCycle?: BillingCycle };
    const billingCycle: BillingCycle = body.billingCycle === 'yearly' ? 'yearly' : 'monthly';
    const productId = getDodoProductId(billingCycle);
    if (!productId) {
      return NextResponse.json({ error: 'Pro checkout is not open yet' }, { status: 503 });
    }

    // One Dodo customer per Supabase user, so subscription webhooks can resolve
    // the owner from customer_id alone.
    const { data: profile } = await admin
      .from('profiles')
      .select('dodo_customer_id')
      .eq('id', user.id)
      .maybeSingle();

    let customerId = (profile?.dodo_customer_id as string | null | undefined) ?? null;
    if (!customerId) {
      customerId = await createDodoCustomer({
        email: user.email,
        name: (user.user_metadata?.full_name as string | undefined) || undefined,
        userId: user.id,
      });
      if (!customerId) throw new Error('Unable to create the Dodo customer');

      const { error } = await admin
        .from('profiles')
        .upsert({ id: user.id, dodo_customer_id: customerId }, { onConflict: 'id' });
      if (error) throw error;
    }

    const session = await createDodoCheckoutSession({
      customerId,
      productId,
      userId: user.id,
    });
    if (!session) throw new Error('Unable to create the checkout session');

    // Ledger only. A failure here must not block a paying customer, so log it.
    const { error: ledgerError } = await admin.from('checkout_sessions').insert({
      user_id: user.id,
      provider: 'dodo',
      provider_id: session.sessionId,
      mode: 'subscription',
      billing_cycle: billingCycle,
      amount: PRO_PRICES[billingCycle].amount,
      currency: PRO_PRICES[billingCycle].currency,
    });
    if (ledgerError) {
      console.error('Dodo checkout ledger insert failed:', ledgerError.message);
    }

    return NextResponse.json({ url: session.checkoutUrl });
  } catch (error) {
    console.error('Dodo checkout error:', error instanceof Error ? error.message : 'unknown');
    return NextResponse.json({ error: 'Unable to start checkout' }, { status: 503 });
  }
}
