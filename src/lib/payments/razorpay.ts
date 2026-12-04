import crypto from 'node:crypto';

export function verifyRazorpayWebhookSignature(rawBody: string, signature: string | null): boolean {
  const secret = process.env.RAZORPAY_WEBHOOK_SECRET;
  if (!secret || !signature) return false;
  const expected = crypto.createHmac('sha256', secret).update(rawBody).digest('hex');
  const expectedBuffer = Buffer.from(expected);
  const receivedBuffer = Buffer.from(signature);
  return expectedBuffer.length === receivedBuffer.length && crypto.timingSafeEqual(expectedBuffer, receivedBuffer);
}

export function getRazorpayAuthHeader(): string | null {
  const keyId = process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID;
  const keySecret = process.env.RAZORPAY_KEY_SECRET;
  if (!keyId || !keySecret) return null;
  return `Basic ${Buffer.from(`${keyId}:${keySecret}`).toString('base64')}`;
}

/**
 * One-time order for the Support NeuroNest donation flow. Amounts are validated
 * upstream (donations.ts) before reaching Razorpay; currency defaults to USD.
 */
export async function createDonationOrder(
  userId: string,
  amount: number,
  currency: string = 'USD',
  displayName: string,
  message: string,
) {
  const auth = getRazorpayAuthHeader();
  if (!auth) throw new Error('Razorpay is not configured');
  const response = await fetch('https://api.razorpay.com/v1/orders', {
    method: 'POST',
    headers: { Authorization: auth, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      amount,
      currency,
      receipt: `nn_donate_${userId.slice(0, 8)}_${Date.now()}`,
      notes: {
        user_id: userId,
        plan_type: 'donation',
        billing_cycle: 'one_time',
        display_name: displayName,
        is_anonymous: displayName === 'Anonymous',
        donation_message: message || '',
      },
    }),
  });
  if (!response.ok) {
    console.error('Razorpay donation order failed:', response.status);
    throw new Error('Unable to start checkout');
  }
  return response.json() as Promise<{ id: string; amount: number; currency: string; receipt: string }>;
}
