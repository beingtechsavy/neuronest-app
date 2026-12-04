import type { Metadata } from 'next';
import Link from 'next/link';
import {
  ArrowRight,
  Check,
  Clock,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Timer,
  X,
} from 'lucide-react';
import { MarketingShell } from '@/components/MarketingShell';
import { Card, CardInset, IconBadge, buttonClass } from '@/components/ui';

export const metadata: Metadata = {
  title: 'How Neuronest works — start the task you keep avoiding',
  description:
    'Neuronest turns a task you are avoiding into one small action you can begin right now. No account needed to try. Built for ADHD and the freeze before starting.',
  alternates: { canonical: 'https://www.neuronest.work/features' },
  openGraph: {
    title: 'How Neuronest works',
    description:
      'One small next action for the moment you know what to do and still cannot start.',
    url: 'https://www.neuronest.work/features',
    siteName: 'NeuroNest',
  },
};

const faqs = [
  {
    q: 'Is Neuronest a to-do list or a planner?',
    a: 'It has tasks and a calendar, but they are not the point. The point is the rescue: the moment you know what to do and cannot begin. You can use only that and ignore everything else.',
  },
  {
    q: 'Do I need an account?',
    a: 'No. A rescue works without signing up. An account only adds history so you can see what has worked before, on any device.',
  },
  {
    q: 'What happens if the first step is still too hard?',
    a: 'You say so, and it gives you a smaller one. There is no penalty, no reset, and no streak to break.',
  },
  {
    q: 'Is this therapy or a medical tool?',
    a: 'No. It is a small tool for starting tasks. It does not diagnose, treat, or replace support from a clinician or coach.',
  },
];

const loop = [
  {
    step: '1',
    title: 'Say what you are avoiding',
    body: 'One line about the task, and one tap for what is actually in the way: too big, too boring, too vague, or no energy left.',
  },
  {
    step: '2',
    title: 'Get one action, not a plan',
    body: 'A single step sized to the energy you said you have, with a timer you start only when you decide to.',
  },
  {
    step: '3',
    title: 'Shrink it until it moves',
    body: 'If it is still too hard, it gives you a smaller one. Stopping is recorded as a stop, not a failure.',
  },
];

const notThis = [
  {
    headline: 'Not a planner',
    body: 'There is nothing to set up before you are allowed to begin. No project structure, no system to maintain.',
  },
  {
    headline: 'Not a habit tracker',
    body: 'Missing a day does not reset anything, and there is no streak to lose.',
  },
  {
    headline: 'Not therapy',
    body: 'It does not diagnose or treat anything. It is a tool for the ten minutes before a task.',
  },
];

export default function FeaturesPage() {
  const faqSchema = {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: faqs.map((item) => ({
      '@type': 'Question',
      name: item.q,
      acceptedAnswer: { '@type': 'Answer', text: item.a },
    })),
  };

  return (
    <MarketingShell back={null}>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(faqSchema) }}
      />

      {/* ── The moment ─────────────────────────────────────────────────── */}
      <header className="max-w-2xl">
        <p className="mb-3 text-xs font-semibold uppercase tracking-wider text-[#14B8A6]">
          How it works
        </p>
        <h1 className="text-3xl font-bold leading-[1.1] tracking-tight sm:text-4xl">
          You know what to do.
          <span className="mt-2 block text-[#2DD4BF]">You still can&apos;t start.</span>
        </h1>
        <p className="mt-5 text-base leading-relaxed text-[#DBDEE1] sm:text-lg">
          Neuronest turns the task you are avoiding into one action small enough to begin,
          sized to the energy you have right now. No system to build first.
        </p>

        <div className="mt-8 flex flex-col gap-3 sm:flex-row">
          <Link
            href="/rescue"
            className={buttonClass({ size: 'lg' })}
          >
            <Sparkles size={20} aria-hidden="true" />
            Try a rescue
          </Link>
          <Link
            href="/pricing"
            className={buttonClass({ variant: 'secondary', size: 'lg' })}
          >
            See pricing
            <ArrowRight size={16} aria-hidden="true" />
          </Link>
        </div>
        <p className="mt-3 flex items-center gap-2 text-sm text-[#949BA4]">
          <ShieldCheck size={15} className="shrink-0" aria-hidden="true" />
          No account needed. One rescue takes about two minutes.
        </p>
      </header>

      {/* ── One rescue, start to finish ────────────────────────────────── */}
      <section aria-labelledby="example" className="mt-14 border-t border-[#383A40] pt-10">
        <h2 id="example" className="text-lg font-bold tracking-tight sm:text-xl">
          One rescue, start to finish
        </h2>
        <p className="mt-2 max-w-xl text-sm leading-relaxed text-[#949BA4]">
          This is the whole product. Everything else is optional.
        </p>

        <Card className="mt-6 p-6 sm:p-8">
          <div className="space-y-5">
            <div>
              <p className="mb-1 text-xs font-semibold uppercase tracking-wider text-[#949BA4]">
                The task
              </p>
              <p className="text-base font-medium text-[#F2F3F5]">Write the history essay</p>
            </div>

            <div>
              <p className="mb-1 text-xs font-semibold uppercase tracking-wider text-[#949BA4]">
                What is in the way
              </p>
              <p className="text-base text-[#DBDEE1]">It feels too big</p>
            </div>

            <CardInset>
              <p className="mb-1.5 flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#2DD4BF]">
                <Timer size={14} aria-hidden="true" />
                The step · 7 minutes
              </p>
              <p className="text-base leading-relaxed text-[#F2F3F5]">
                Open the document and write the one sentence you already know belongs in it.
                That is the whole task.
              </p>
            </CardInset>

            <p className="text-sm leading-relaxed text-[#949BA4]">
              Still too hard? Say so and it gives you a smaller step. No guilt, no reset.
              That is the whole trick: the goal shrinks, never the ambition.
            </p>
          </div>
        </Card>
      </section>

      {/* ── The loop ───────────────────────────────────────────────────── */}
      <section aria-labelledby="loop" className="mt-14 border-t border-[#383A40] pt-10">
        <h2 id="loop" className="text-lg font-bold tracking-tight sm:text-xl">
          What happens in the two minutes
        </h2>
        <ol className="mt-6 grid gap-4 sm:grid-cols-3">
          {loop.map((item) => (
            <li key={item.step}>
              <Card className="h-full p-5">
                <span className="mb-3 flex h-8 w-8 items-center justify-center rounded-lg bg-[#14B8A6]/15 text-sm font-bold text-[#2DD4BF]">
                  {item.step}
                </span>
                <h3 className="mb-1.5 text-sm font-semibold text-[#F2F3F5]">{item.title}</h3>
                <p className="text-sm leading-relaxed text-[#949BA4]">{item.body}</p>
              </Card>
            </li>
          ))}
        </ol>
      </section>

      {/* ── What it is not ─────────────────────────────────────────────── */}
      <section aria-labelledby="not" className="mt-14 border-t border-[#383A40] pt-10">
        <h2 id="not" className="text-lg font-bold tracking-tight sm:text-xl">
          What it is not
        </h2>
        <ul className="mt-5 grid gap-3 sm:grid-cols-3">
          {notThis.map((item) => (
            <li key={item.headline} className="flex gap-3">
              <X size={16} className="mt-1 shrink-0 text-[#E8A33D]" aria-hidden="true" />
              <div>
                <p className="text-sm font-semibold text-[#F2F3F5]">{item.headline}</p>
                <p className="mt-1 text-sm leading-relaxed text-[#949BA4]">{item.body}</p>
              </div>
            </li>
          ))}
        </ul>
      </section>

      {/* ── What you get ───────────────────────────────────────────────── */}
      <section aria-labelledby="get" className="mt-14 border-t border-[#383A40] pt-10">
        <div className="grid gap-6 lg:grid-cols-2 lg:items-start">
          <div>
            <h2 id="get" className="text-lg font-bold tracking-tight sm:text-xl">
              Free where it counts
            </h2>
            <p className="mt-2 max-w-md text-sm leading-relaxed text-[#949BA4]">
              Rescue is free and does not need an account. The paid tier exists for people
              who want their history everywhere and more AI breakdowns — not to unlock the
              thing that actually helps.
            </p>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <CardInset>
              <p className="text-sm font-semibold text-[#F2F3F5]">Free</p>
              <ul className="mt-3 space-y-2 text-sm text-[#DBDEE1]">
                <li className="flex gap-2"><Check size={15} className="mt-0.5 shrink-0 text-[#23A55A]" aria-hidden="true" />Unlimited rescues</li>
                <li className="flex gap-2"><Check size={15} className="mt-0.5 shrink-0 text-[#23A55A]" aria-hidden="true" />History on this device</li>
                <li className="flex gap-2"><Check size={15} className="mt-0.5 shrink-0 text-[#23A55A]" aria-hidden="true" />3 projects, 3 AI breakdowns a day</li>
              </ul>
            </CardInset>
            <CardInset>
              <p className="text-sm font-semibold text-[#2DD4BF]">Pro · $7/month</p>
              <ul className="mt-3 space-y-2 text-sm text-[#DBDEE1]">
                <li className="flex gap-2"><Check size={15} className="mt-0.5 shrink-0 text-[#2DD4BF]" aria-hidden="true" />History on every device</li>
                <li className="flex gap-2"><Check size={15} className="mt-0.5 shrink-0 text-[#2DD4BF]" aria-hidden="true" />20 AI breakdowns a day</li>
                <li className="flex gap-2"><Check size={15} className="mt-0.5 shrink-0 text-[#2DD4BF]" aria-hidden="true" />Unlimited projects</li>
              </ul>
            </CardInset>
          </div>
        </div>
      </section>

      {/* ── Questions ──────────────────────────────────────────────────── */}
      <section aria-labelledby="faq" className="mt-14 border-t border-[#383A40] pt-10">
        <h2 id="faq" className="text-lg font-bold tracking-tight sm:text-xl">
          Questions people actually ask
        </h2>
        <dl className="mt-6 max-w-2xl space-y-5">
          {faqs.map((item) => (
            <div key={item.q}>
              <dt className="text-sm font-semibold text-[#F2F3F5]">{item.q}</dt>
              <dd className="mt-1 text-sm leading-relaxed text-[#949BA4]">{item.a}</dd>
            </div>
          ))}
        </dl>
      </section>

      {/* ── Founder line + close ───────────────────────────────────────── */}
      <section aria-labelledby="close" className="mt-14 border-t border-[#383A40] pt-10">
        <div className="max-w-2xl">
          <IconBadge tone="brand" size="md" className="mb-4">
            <RotateCcw size={18} aria-hidden="true" />
          </IconBadge>
          <h2 id="close" className="text-lg font-bold tracking-tight sm:text-xl">
            Built by one person who could not start his own tasks
          </h2>
          <p className="mt-2 text-sm leading-relaxed text-[#949BA4]">
            Rescue is free and works without an account because that is how it had to work
            for me. If it does not help you begin, tell me — that feedback is worth more
            than a signup.
          </p>

          <div className="mt-6 flex flex-col gap-3 sm:flex-row">
            <Link href="/rescue" className={buttonClass({ size: 'lg' })}>
              <Clock size={18} aria-hidden="true" />
              Start with one task
            </Link>
            <Link
              href="/pricing"
              className={buttonClass({ variant: 'ghost', size: 'lg' })}
            >
              See pricing
            </Link>
          </div>
        </div>
      </section>
    </MarketingShell>
  );
}
