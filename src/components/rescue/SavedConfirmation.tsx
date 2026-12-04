'use client';

import React from 'react';
import Link from 'next/link';
import { CheckCircle2, LayoutDashboard, RotateCcw, History } from 'lucide-react';
import type { RescueSessionData } from '@/types/rescue';
import { Button, Card, CardInset, buttonClass } from '@/components/ui';

interface SavedConfirmationProps {
  sessionData: RescueSessionData;
  onAnother: () => void;
}

/**
 * The end of the loop is not a dead end. Every rescue finishes with three
 * continuations: back to the workspace, into the history, or another rescue.
 */
export default function SavedConfirmation({ sessionData, onAnother }: SavedConfirmationProps) {
  return (
    <div className="flex min-h-[60vh] flex-col items-center justify-center px-4">
      <Card className="mx-auto w-full max-w-md text-center">
        <CheckCircle2 size={34} className="mx-auto mb-4 text-[#23A55A]" aria-hidden="true" />

        <h2 className="mb-2 text-2xl font-bold tracking-tight text-[#F2F3F5]">
          Saved to your history
        </h2>
        <p className="mb-6 text-sm leading-relaxed text-[#949BA4]">
          You can come back to this session whenever you want to see what worked.
        </p>

        <CardInset className="mb-6 text-left">
          <p className="mb-1 text-xs font-semibold uppercase tracking-wider text-[#2DD4BF]">Task</p>
          <p className="break-words font-medium text-[#F2F3F5]">{sessionData.taskText}</p>
        </CardInset>

        <div className="space-y-3">
          <Link
            href="/dashboard"
            className={buttonClass({ fullWidth: true, size: 'lg' })}
          >
            <LayoutDashboard size={18} aria-hidden="true" />
            Back to dashboard
          </Link>
          <Link
            href="/sessions"
            className={buttonClass({ variant: 'secondary', fullWidth: true })}
          >
            <History size={17} aria-hidden="true" />
            See all sessions
          </Link>
          <Button variant="ghost" fullWidth onClick={onAnother}>
            <RotateCcw size={16} aria-hidden="true" />
            Start another rescue
          </Button>
        </div>
      </Card>
    </div>
  );
}
