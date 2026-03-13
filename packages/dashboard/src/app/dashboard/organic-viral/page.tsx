'use client';

import { useState } from 'react';

type TabKey = 'pages' | 'posts' | 'week';

const TABS: Array<{ key: TabKey; label: string }> = [
  { key: 'pages', label: 'Monitored Pages' },
  { key: 'posts', label: 'All Posts' },
  { key: 'week', label: 'This Week' },
];

const POST_COLUMNS = ['Post', 'Type', 'Likes', 'Comments', 'Shares', 'Viral Score', 'Posted'];

const WEEKLY_PLACEHOLDERS = [
  {
    title: 'Top Performers',
    description: 'Weekly highlights will appear here after your first scan',
  },
  {
    title: 'Fastest Movers',
    description: 'Weekly highlights will appear here after your first scan',
  },
  {
    title: 'Audience Signals',
    description: 'Weekly highlights will appear here after your first scan',
  },
];

export default function OrganicViralPage() {
  const [activeTab, setActiveTab] = useState<TabKey>('pages');

  return (
    <div className="min-h-screen bg-[var(--color-background)] p-6 lg:p-8">
      <header className="mb-8">
        <div>
          <h1 className="font-display text-3xl lg:text-4xl font-medium tracking-tight text-[var(--color-text-primary)]">
            Organic Viral Intelligence
          </h1>
          <p className="mt-2 flex items-center gap-2 text-[var(--color-text-secondary)]">
            <span className="inline-block w-1.5 h-1.5 rounded-full bg-[var(--color-primary)]" />
            Monitor Facebook pages and reels for viral organic content. Track
            engagement metrics and discover what resonates with audiences.
          </p>
        </div>
      </header>

      <nav className="mb-8">
        <div className="flex gap-1 p-1.5 rounded-xl bg-[var(--color-surface-1)] border border-[var(--color-border-subtle)] overflow-x-auto">
          {TABS.map((tab) => (
            <button
              key={tab.key}
              onClick={() => setActiveTab(tab.key)}
              className={`relative px-5 py-2.5 rounded-lg text-sm font-semibold whitespace-nowrap transition-all duration-200 ${
                activeTab === tab.key
                  ? 'bg-[var(--color-primary)] text-[var(--color-text-inverted)] shadow-[var(--shadow-glow)]'
                  : 'text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)] hover:bg-[var(--color-surface-hover)]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </nav>

      <section>
        {activeTab === 'pages' && (
          <div className="surface p-8 lg:p-10 text-center">
            <div className="w-14 h-14 mx-auto mb-5 rounded-2xl bg-[var(--color-primary-subtle)] flex items-center justify-center">
              <svg
                className="w-7 h-7 text-[var(--color-primary)]"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M17 20h5V4H2v16h5m10 0v-6a2 2 0 00-2-2H9a2 2 0 00-2 2v6m10 0H7"
                />
              </svg>
            </div>
            <h2 className="font-display text-xl font-medium text-[var(--color-text-primary)] mb-2">
              Monitored Pages
            </h2>
            <p className="max-w-2xl mx-auto mb-6 text-[var(--color-text-secondary)]">
              Add Facebook page URLs to start monitoring viral content
            </p>
            <button className="btn btn-primary">
              <svg
                className="w-4 h-4 mr-2"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M12 4v16m8-8H4"
                />
              </svg>
              Add Page
            </button>
          </div>
        )}

        {activeTab === 'posts' && (
          <div className="surface overflow-hidden">
            <div className="px-6 py-5 border-b border-[var(--color-border-subtle)]">
              <h2 className="font-display text-xl font-medium text-[var(--color-text-primary)]">
                All Posts
              </h2>
              <p className="mt-1 text-sm text-[var(--color-text-muted)]">
                Scanned organic posts and reels will populate this feed once
                monitoring starts.
              </p>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-left text-[var(--color-text-muted)] border-b border-[var(--color-border)]">
                    {POST_COLUMNS.map((column, index) => (
                      <th
                        key={column}
                        className={`px-6 py-4 font-medium ${index === 0 ? '' : 'text-center'}`}
                      >
                        {column}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <td
                      colSpan={POST_COLUMNS.length}
                      className="px-6 py-16 text-center text-[var(--color-text-secondary)]"
                    >
                      <div className="w-12 h-12 mx-auto mb-4 rounded-xl bg-[var(--color-surface-2)] flex items-center justify-center">
                        <svg
                          className="w-6 h-6 text-[var(--color-text-muted)]"
                          fill="none"
                          viewBox="0 0 24 24"
                          stroke="currentColor"
                        >
                          <path
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            strokeWidth={2}
                            d="M9 17v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v8m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v12a2 2 0 01-2 2h-2a2 2 0 01-2-2z"
                          />
                        </svg>
                      </div>
                      <p className="font-medium text-[var(--color-text-primary)]">
                        No posts yet
                      </p>
                      <p className="mt-1 text-sm text-[var(--color-text-muted)]">
                        Connect pages and run a scan to start collecting viral
                        organic posts.
                      </p>
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        )}

        {activeTab === 'week' && (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4 lg:gap-6">
            {WEEKLY_PLACEHOLDERS.map((item) => (
              <div key={item.title} className="surface p-6">
                <div className="w-10 h-10 mb-4 rounded-xl bg-[var(--color-secondary)]/10 text-[var(--color-secondary)] flex items-center justify-center">
                  <svg
                    className="w-5 h-5"
                    fill="none"
                    viewBox="0 0 24 24"
                    stroke="currentColor"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth={2}
                      d="M13 7h8m0 0v8m0-8l-8 8-4-4-6 6"
                    />
                  </svg>
                </div>
                <h2 className="font-display text-lg font-medium text-[var(--color-text-primary)] mb-2">
                  {item.title}
                </h2>
                <p className="text-[var(--color-text-secondary)]">
                  {item.description}
                </p>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
