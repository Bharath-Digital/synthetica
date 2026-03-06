'use client';

import { useState } from 'react';
import { SUPPORTED_CATEGORIES } from '@synthetica/shared';

export default function BrandsPage() {
  const [showCreateModal, setShowCreateModal] = useState(false);

  return (
    <div className="p-6">
      {/* Header */}
      <div className="flex items-center justify-between mb-8">
        <div>
          <h1 className="font-display text-3xl font-medium tracking-tight text-gradient">
            Brands
          </h1>
          <p className="text-[var(--color-text-secondary)] mt-1">
            Manage your brands and their category intelligence packs
          </p>
        </div>
        <button
          onClick={() => setShowCreateModal(true)}
          className="btn btn-primary"
        >
          <svg
            className="w-5 h-5 mr-2"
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
          Create Brand
        </button>
      </div>

      {/* Empty State */}
      <div className="surface p-16 text-center transition-all duration-200 hover:border-[var(--color-border)]">
        <div className="w-16 h-16 mx-auto mb-4 rounded-full bg-[var(--color-primary-subtle)] flex items-center justify-center">
          <svg
            className="w-8 h-8 text-[var(--color-primary)]"
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth={2}
              d="M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4"
            />
          </svg>
        </div>
        <h2 className="font-display text-xl font-medium mb-2">No brands yet</h2>
        <p className="text-[var(--color-text-secondary)] mb-6 max-w-md mx-auto">
          Create your first brand to start building category intelligence packs
          and running strategy sessions.
        </p>
        <button
          onClick={() => setShowCreateModal(true)}
          className="btn btn-primary"
        >
          Create your first brand
        </button>
      </div>

      {/* Create Modal */}
      {showCreateModal && (
        <CreateBrandModal onClose={() => setShowCreateModal(false)} />
      )}
    </div>
  );
}

function CreateBrandModal({ onClose }: { onClose: () => void }) {
  const [name, setName] = useState('');
  const [category, setCategory] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);

    // TODO(#37): Call API to create brand - integrate with /api/v1/brands endpoint
    // Loading state is currently mocked with setTimeout; replace with actual API call
    console.log('Creating brand:', { name, category });

    setTimeout(() => {
      setLoading(false);
      onClose();
    }, 1000);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center">
      {/* Backdrop */}
      <div
        className="absolute inset-0 bg-black/60 backdrop-blur-sm"
        onClick={onClose}
      />

      {/* Modal */}
      <div className="relative surface p-6 w-full max-w-md mx-4 shadow-[var(--shadow-lg)]">
        <div className="flex items-center justify-between mb-6">
          <h2 className="font-display text-xl font-medium">Create Brand</h2>
          <button
            onClick={onClose}
            className="p-2 hover:bg-[var(--color-surface-hover)] rounded-lg transition-colors"
          >
            <svg
              className="w-5 h-5 text-[var(--color-text-muted)]"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M6 18L18 6M6 6l12 12"
              />
            </svg>
          </button>
        </div>

        <form onSubmit={handleSubmit}>
          <div className="mb-4">
            <label htmlFor="name" className="block text-sm font-medium text-[var(--color-text-secondary)] mb-2">
              Brand Name
            </label>
            <input
              id="name"
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g., Acme Electronics"
              required
              className="input"
            />
          </div>

          <div className="mb-6">
            <label htmlFor="category" className="block text-sm font-medium text-[var(--color-text-secondary)] mb-2">
              Category
            </label>
            <select
              id="category"
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              required
              className="input cursor-pointer"
            >
              <option value="">Select a category</option>
              {SUPPORTED_CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {cat.split('_').map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(' ')}
                </option>
              ))}
            </select>
          </div>

          <div className="flex gap-3">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 btn btn-secondary"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={loading}
              className="flex-1 btn btn-primary disabled:opacity-50"
            >
              {loading ? 'Creating...' : 'Create Brand'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
