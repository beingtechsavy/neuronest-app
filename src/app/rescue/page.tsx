'use client';

import type { Metadata } from 'next';
import Link from 'next/link';
import React from 'react';
import RescueContainer from '@/components/rescue/RescueContainer';
export default function RescuePage() {
  return (
    <main className="min-h-[100dvh] bg-[#1E1F22] text-[#F2F3F5] transition-colors">
      <div className="max-w-3xl mx-auto px-4 py-8">
        <Link
          href="/dashboard"
          className="inline-flex items-center gap-2 mb-6 text-sm font-medium text-[#949BA4] transition-colors hover:text-[#2DD4BF]"
        >
          ← Back to dashboard
        </Link>
        <RescueContainer />
      </div>
    </main>
  );
}