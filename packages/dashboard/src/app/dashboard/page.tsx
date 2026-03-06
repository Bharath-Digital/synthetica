'use client';

import { useEffect, useState, useCallback } from 'react';
import Link from 'next/link';
import { supabase } from '@/lib/supabase';
import type { User } from '@supabase/supabase-js';

export default function DashboardPage() {
  const [user, setUser] = useState<User | null>(null);

  const fetchUser = useCallback(() => {
    supabase.auth.getUser().then(({ data: { user } }) => {
      setUser(user);
    });
  }, []);

  useEffect(() => {
    fetchUser();
  }, [fetchUser]);

  // Get first name from email
  const firstName = user?.email?.split('@')[0]?.split('.')[0] || '';
  const greeting = getGreeting();

  return (
    <div className="max-w-6xl">
      {/* ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
       * HEADER
       * ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━ */}
      <header className="mb-12">
        <p className="text-[--color-text-muted] text-sm mb-1">{greeting}</p>
        <h1 className="font-display text-3xl font-medium text-[--color-text-primary]">
          {firstName ? `Welcome back, ${capitalize(firstName)}` : 'Welcome back'}
        </h1>
      </header>

      {/* ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
       * STATS ROW
       * ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━ */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-12">
        <StatCard
          label="Active Brands"
          value="0"
          sublabel="brands configured"
        />
        <StatCard
          label="Strategy Sessions"
          value="0"
          sublabel="this month"
        />
        <StatCard
          label="Session Credits"
          value="10"
          sublabel="remaining"
          accent
        />
        <StatCard
          label="LLM Cost"
          value="$0.00"
          sublabel="month to date"
        />
      </div>

      {/* ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
       * QUICK ACTIONS + EMPTY STATE
       * ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━ */}
      <div className="grid lg:grid-cols-5 gap-8 mb-12">
        {/* Quick Actions */}
        <div className="lg:col-span-2 space-y-3">
          <h2 className="text-sm font-medium text-[--color-text-muted] uppercase tracking-wider mb-4">
            Quick Actions
          </h2>
          <QuickAction
            href="/dashboard/brands"
            icon={<BrandIcon />}
            title="Create a brand"
            description="Set up brand profile and connect ad accounts"
          />
          <QuickAction
            href="/dashboard/intelligence"
            icon={<IntelligenceIcon />}
            title="Explore CISE packs"
            description="Browse category intelligence data"
          />
          <QuickAction
            href="/dashboard/strategy"
            icon={<StrategyIcon />}
            title="Run a strategy session"
            description="Generate TAFP matrix recommendations"
          />
        </div>

        {/* Empty State */}
        <div className="lg:col-span-3 surface p-8 flex flex-col items-center justify-center text-center min-h-[280px]">
          <div className="w-14 h-14 rounded-xl bg-[--color-primary-subtle] flex items-center justify-center mb-6">
            <svg
              className="w-7 h-7 text-[--color-primary]"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
              strokeWidth={1.5}
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M12 4.5v15m7.5-7.5h-15"
              />
            </svg>
          </div>
          <h3 className="font-display text-xl font-medium text-[--color-text-primary] mb-2">
            Create your first brand
          </h3>
          <p className="text-[--color-text-secondary] max-w-sm mb-6 leading-relaxed">
            Start by setting up a brand profile. You&apos;ll be able to generate CISE packs,
            run strategy sessions, and connect your Meta ad accounts.
          </p>
          <Link href="/dashboard/brands" className="btn btn-primary">
            Create Brand
          </Link>
        </div>
      </div>

      {/* ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
       * RECENT ACTIVITY
       * ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━ */}
      <section>
        <h2 className="text-sm font-medium text-[--color-text-muted] uppercase tracking-wider mb-4">
          Recent Activity
        </h2>
        <div className="surface p-6">
          <div className="flex flex-col items-center justify-center py-8 text-center">
            <p className="text-[--color-text-muted]">
              No recent activity yet. Create a brand to get started.
            </p>
          </div>
        </div>
      </section>
    </div>
  );
}

/* ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
 * COMPONENTS
 * ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━ */

function StatCard({
  label,
  value,
  sublabel,
  accent = false,
}: {
  label: string;
  value: string;
  sublabel: string;
  accent?: boolean;
}) {
  return (
    <div className="surface p-5">
      <p className="text-sm text-[--color-text-muted] mb-1">{label}</p>
      <p
        className={`font-display text-3xl font-medium tabular-nums ${
          accent ? 'text-[--color-primary]' : 'text-[--color-text-primary]'
        }`}
      >
        {value}
      </p>
      <p className="text-xs text-[--color-text-muted] mt-1">{sublabel}</p>
    </div>
  );
}

function QuickAction({
  href,
  icon,
  title,
  description,
}: {
  href: string;
  icon: React.ReactNode;
  title: string;
  description: string;
}) {
  return (
    <Link
      href={href}
      className="group flex items-start gap-4 p-4 rounded-lg border border-[--color-border-subtle] hover:border-[--color-border] hover:bg-[--color-surface-1] transition-all"
    >
      <div className="w-10 h-10 rounded-lg bg-[--color-surface-2] flex items-center justify-center text-[--color-text-secondary] group-hover:text-[--color-primary] group-hover:bg-[--color-primary-subtle] transition-colors">
        {icon}
      </div>
      <div className="flex-1 min-w-0">
        <p className="font-medium text-[--color-text-primary] group-hover:text-[--color-primary] transition-colors">
          {title}
        </p>
        <p className="text-sm text-[--color-text-muted] mt-0.5">{description}</p>
      </div>
      <svg
        className="w-5 h-5 text-[--color-text-muted] group-hover:text-[--color-primary] transition-colors mt-0.5"
        fill="none"
        viewBox="0 0 24 24"
        stroke="currentColor"
      >
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M9 5l7 7-7 7" />
      </svg>
    </Link>
  );
}

/* ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
 * ICONS
 * ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━ */

function BrandIcon() {
  return (
    <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
      <path strokeLinecap="round" strokeLinejoin="round" d="M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4" />
    </svg>
  );
}

function IntelligenceIcon() {
  return (
    <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
      <path strokeLinecap="round" strokeLinejoin="round" d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" />
    </svg>
  );
}

function StrategyIcon() {
  return (
    <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
      <path strokeLinecap="round" strokeLinejoin="round" d="M9.663 17h4.673M12 3v1m6.364 1.636l-.707.707M21 12h-1M4 12H3m3.343-5.657l-.707-.707m2.828 9.9a5 5 0 117.072 0l-.548.547A3.374 3.374 0 0014 18.469V19a2 2 0 11-4 0v-.531c0-.895-.356-1.754-.988-2.386l-.548-.547z" />
    </svg>
  );
}

/* ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
 * UTILITIES
 * ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━ */

function getGreeting(): string {
  const hour = new Date().getHours();
  if (hour < 12) return 'Good morning';
  if (hour < 17) return 'Good afternoon';
  return 'Good evening';
}

function capitalize(str: string): string {
  return str.charAt(0).toUpperCase() + str.slice(1);
}
