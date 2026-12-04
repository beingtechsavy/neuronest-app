import { NextRequest, NextResponse } from 'next/server';
import { getAuthenticatedUser } from '@/lib/serverAuth';
import { getAdminSupabase } from '@/lib/payments/entitlements';
import { createDodoPortalLink, isDodoConfigured } from '@/lib/payments/dodo';

export const runtime = 'nodejs';

/**
 * Returns a signed Dodo customer-portal link so a subscriber can change their
 * card or cancel. The portal is the only place cancellation happens; keeping
 * this server-side means the customer id never comes from the client.
 */
export async function POST(request: NextRequest) {
  const user = await getAuthenticatedUser(request);
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  if (!isDodoConfigured()) {
    return NextResponse.json({ error: 'Billing is not configured' }, { status: 503 });
  }

  const admin = getAdminSupabase();
  if (!admin) return NextResponse.json({ error: 'Storage is not configured' }, { status: 503 });

  const { data: profile } = await admin
    .from('profiles')
    .select('dodo_customer_id')
    .eq('id', user.id)
    .maybeSingle();

  const customerId = (profile?.dodo_customer_id as string | null | undefined) ?? null;
  if (!customerId) {
    return NextResponse.json({ error: 'No subscription found for this account' }, { status: 404 });
  }

  const link = await createDodoPortalLink(customerId);
  if (!link) {
    return NextResponse.json({ error: 'Unable to open the billing portal' }, { status: 502 });
  }

  return NextResponse.json({ url: link });
}
