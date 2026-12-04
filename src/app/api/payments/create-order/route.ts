import { NextResponse } from 'next/server';

/**
 * Retired. Pro subscriptions moved to Dodo Payments; Razorpay now handles
 * donations only. This endpoint is kept as an explicit tombstone so any old
 * client, bookmark, or stale build gets a clear answer instead of a second,
 * divergent checkout path that would write subscriptions as `provider=razorpay`.
 */
export async function POST() {
  return NextResponse.json(
    { error: 'Pro checkout moved to /api/payments/dodo/checkout' },
    { status: 410 },
  );
}
