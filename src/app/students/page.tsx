import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowRight, KeyRound, UserPlus, Sparkles } from 'lucide-react';
import { MarketingShell } from '@/components/MarketingShell';
import { Card, CardInset, IconBadge, buttonClass } from '@/components/ui';

export const metadata: Metadata = {
  title: 'Campus access — redeem your Neuronest code',
  description:
    'Students at partner clubs and campus programmes get Neuronest Pro free for four months. Three steps: get your code, create an account, enter it at checkout.',
  alternates: { canonical: 'https://www.neuronest.work/students' },
};

const steps = [
  {
    icon: <KeyRound size={18} aria-hidden="true" />,
    title: 'Get your code',
    body: 'Your club or disability office shares a code with members. It looks like MICHIGAN50 or CORNELL50. If you do not have one, ask your club — that is where they come from.',
  },
  {
    icon: <UserPlus size={18} aria-hidden="true" />,
    title: 'Create a free account',
    body: 'Use the same email you gave your club. If you already have an account, just log in.',
  },
  {
    icon: <Sparkles size={18} aria-hidden="true" />,
    title: 'Enter it at checkout',
    body: 'Open Pricing, choose Monthly, and paste the code. The total becomes $0.00 for four months. After that it is $7 a month, and you can cancel any time.',
  },
];

export default function StudentsPage() {
  return (
    <MarketingShell back={{ href: '/', label: 'Back to home' }}>
      <header className="max-w-2xl">
        <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-[#14B8A6]">
          Campus access
        </p>
        <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">
          Free Pro for four months
        </h1>
        <p className="mt-3 text-base leading-relaxed text-[#949BA4]">
          If your club or campus programme is part of this, you already have a code.
          Here is what to do with it.
        </p>
      </header>

      <ol className="mt-8 grid gap-4 sm:grid-cols-3">
        {steps.map((step, index) => (
          <li key={step.title}>
            <Card className="h-full p-5">
              <div className="mb-3 flex items-center gap-2">
                <IconBadge tone="brand" size="sm">{step.icon}</IconBadge>
                <span className="text-xs font-semibold uppercase tracking-wider text-[#949BA4]">
                  Step {index + 1}
                </span>
              </div>
              <h2 className="mb-1.5 text-sm font-semibold text-[#F2F3F5]">{step.title}</h2>
              <p className="text-sm leading-relaxed text-[#949BA4]">{step.body}</p>
            </Card>
          </li>
        ))}
      </ol>

      <CardInset className="mt-6 max-w-2xl">
        <p className="text-sm leading-relaxed text-[#DBDEE1]">
          Pro includes cloud Rescue history on every device, 20 AI breakdowns a day, and
          unlimited projects. Rescue itself is free and works without an account — the code
          is for everything around it.
        </p>
      </CardInset>

      <div className="mt-8 flex flex-col gap-3 sm:flex-row">
        <Link href="/pricing" className={buttonClass({ size: 'lg' })}>
          Redeem at checkout
          <ArrowRight size={18} aria-hidden="true" />
        </Link>
        <Link
          href="/rescue"
          className={buttonClass({ variant: 'secondary', size: 'lg' })}
        >
          Try a rescue without an account
        </Link>
      </div>

      <p className="mt-6 max-w-xl text-sm leading-relaxed text-[#6E747B]">
        No code, and your club is not listed? Email arpan@neuronest.work with your club name
        and I will send one.
      </p>
    </MarketingShell>
  );
}
