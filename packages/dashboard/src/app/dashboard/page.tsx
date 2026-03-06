'use client';

import { useEffect, useState, useCallback } from 'react';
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

  return (
    <div>
      {/* Header */}
      <div className="mb-8">
        <h1 className="text-3xl font-bold gradient-text">Dashboard</h1>
        <p className="text-text-secondary mt-1">
          Welcome back{user?.email ? `, ${user.email}` : ''}
        </p>
      </div>

      {/* Stats Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 mb-8">
        <StatCard
          title="Active Brands"
          value="0"
          change="+0%"
          changeType="neutral"
        />
        <StatCard
          title="Strategy Sessions"
          value="0"
          change="+0%"
          changeType="neutral"
        />
        <StatCard
          title="Session Credits"
          value="10"
          change="Remaining"
          changeType="neutral"
        />
        <StatCard
          title="LLM Cost (MTD)"
          value="$0.00"
          change="+0%"
          changeType="neutral"
        />
      </div>

      {/* Empty State */}
      <div className="card text-center py-16">
        <div className="w-16 h-16 mx-auto mb-4 rounded-full bg-primary/10 flex items-center justify-center">
          <svg
            className="w-8 h-8 text-primary"
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth={2}
              d="M12 6v6m0 0v6m0-6h6m-6 0H6"
            />
          </svg>
        </div>
        <h2 className="text-xl font-semibold mb-2">Create your first brand</h2>
        <p className="text-text-secondary mb-6 max-w-md mx-auto">
          Get started by creating a brand. You'll be able to build CISE packs,
          run strategy sessions, and connect your Meta ad accounts.
        </p>
        <a href="/dashboard/brands" className="btn btn-primary">
          Create Brand
        </a>
      </div>

      {/* Recent Activity */}
      <div className="mt-8">
        <h2 className="text-xl font-semibold mb-4">Recent Activity</h2>
        <div className="card">
          <p className="text-text-muted text-center py-8">
            No recent activity to show
          </p>
        </div>
      </div>
    </div>
  );
}

function StatCard({
  title,
  value,
  change,
  changeType,
}: {
  title: string;
  value: string;
  change: string;
  changeType: 'positive' | 'negative' | 'neutral';
}) {
  const changeColor = {
    positive: 'text-success',
    negative: 'text-error',
    neutral: 'text-text-muted',
  }[changeType];

  return (
    <div className="card">
      <p className="text-text-secondary text-sm">{title}</p>
      <p className="text-2xl font-bold mt-1">{value}</p>
      <p className={`text-sm mt-1 ${changeColor}`}>{change}</p>
    </div>
  );
}
