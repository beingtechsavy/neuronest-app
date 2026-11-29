'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { CheckCircle2, Clock, Loader2 } from 'lucide-react';
import { supabase } from '@/lib/supabaseClient';
import { Card, PageShell, buttonClass } from '@/components/ui';

type State = 'checking' | 'active' | 'slow';

const POLL_MS = 4000;
const MAX_ATTEMPTS = 9;

/**
 * Dodo returns the browser here before its webhook has necessarily landed.
 * Nothing is granted on this page — it only waits for the subscription row to
 * appear, which the webhook writes.
 */
export default function BillingSuccessPage() {
  const [state, setState] = useState<State>('checking');

  useEffect(() => {
    let cancelled = false;
    let attempts = 0;
    let timer: ReturnType<typeof setTimeout> | null = null;

    const check = async () => {
      if (cancelled) return;
      attempts += 1;
      try {
        const { data: { session } } = await supabase.auth.getSession();
        if (!session) {
          if (!cancelled) setState('slow');
          return;
        }
        const response = await fetch('/api/subscription/check-limits', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${session.access_token}`,
          },
          body: JSON.stringify({ limitType: 'ai' }),
        });
        if (response.ok) {
          const data = await response.json();
          if (data.planType === 'pro') {
            if (!cancelled) setState('active');
            return;
          }
        }
      } catch {
        // Keep polling; a transient failure is not a failed payment.
      }

      if (attempts >= MAX_ATTEMPTS) {
        if (!cancelled) setState('slow');
        return;
      }
      timer = setTimeout(check, POLL_MS);
    };

    check();
    return () => {
      cancelled = true;
      if (timer) clearTimeout(timer);
    };
  }, []);

  return (
    <PageShell width="narrow">
      <Card className="mx-auto max-w-lg text-center">
        {state === 'checking' && (
          <>
            <Loader2
              size={28}
              className="mx-auto mb-4 animate-spin text-[#2DD4BF] motion-reduce:animate-none"
              aria-hidden="true"
            />
            <h1 className="text-xl font-bold tracking-tight text-[#F2F3F5]">Confirming your payment</h1>
            <p className="mx-auto mt-2 max-w-sm text-sm leading-relaxed text-[#949BA4]">
              Dodo Payments has taken the charge. Your Pro features switch on as soon as their
              confirmation reaches us, usually within a minute.
            </p>
          </>
        )}

        {state === 'active' && (
          <>
            <CheckCircle2 size={28} className="mx-auto mb-4 text-[#23A55A]" aria-hidden="true" />
            <h1 className="text-xl font-bold tracking-tight text-[#F2F3F5]">Pro is on</h1>
            <p className="mx-auto mt-2 max-w-sm text-sm leading-relaxed text-[#949BA4]">
              Your receipt is on its way by email. Everything Pro includes is available now.
            </p>
            <Link
              href="/dashboard"
              className={buttonClass({ size: 'md', fullWidth: true })}
              style={{ marginTop: '1.25rem' }}
            >
              Go to your dashboard
            </Link>
          </>
        )}

        {state === 'slow' && (
          <>
            <Clock size={28} className="mx-auto mb-4 text-[#E8A33D]" aria-hidden="true" />
            <h1 className="text-xl font-bold tracking-tight text-[#F2F3F5]">Still confirming</h1>
            <p className="mx-auto mt-2 max-w-sm text-sm leading-relaxed text-[#949BA4]">
              The payment went through, but the confirmation has not reached us yet. This can take
              a few minutes. Refresh this page or check your dashboard shortly. If it never
              activates, reply to your Dodo receipt and we will sort it out.
            </p>
            <div className="mt-5 flex flex-col gap-2 sm:flex-row sm:justify-center">
              <Link href="/dashboard" className={buttonClass({ variant: 'secondary', size: 'md' })}>
                Open dashboard
              </Link>
              <button
                type="button"
                onClick={() => window.location.reload()}
                className={buttonClass({ variant: 'ghost', size: 'md' })}
              >
                Check again
              </button>
            </div>
          </>
        )}
      </Card>

      <p className="mt-6 text-center text-xs text-[#6E747B]">
        Payments are processed by Dodo Payments, the merchant of record. Your card statement will
        show DODO PAY.
      </p>
    </PageShell>
  );
}
