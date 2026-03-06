'use client';

import { useState, useEffect } from 'react';
import { SUPPORTED_CATEGORIES } from '@synthetica/shared';
import type { Brand } from '@synthetica/shared';
import { getBrands, createBrand } from '@/lib/api';
import { MOCK_BRANDS } from '@/lib/mocks/brands';

// ============================================================================
// DATA FETCHING HOOK
// ============================================================================

interface BrandsPageData {
  brands: Brand[];
  isLoading: boolean;
  isUsingMockData: boolean;
  refetch: () => void;
}

function useBrandsData(): BrandsPageData {
  const [brands, setBrands] = useState<Brand[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isUsingMockData, setIsUsingMockData] = useState(true);

  const fetchData = async () => {
    setIsLoading(true);
    try {
      const response = await getBrands();

      if (response.success && response.data) {
        setBrands(response.data);
        setIsUsingMockData(false);
      } else {
        // API call failed - use mock data
        setBrands(MOCK_BRANDS);
        setIsUsingMockData(true);
      }
    } catch {
      // Network error - fall back to mock data
      console.warn('Brands API unavailable, using mock data');
      setBrands(MOCK_BRANDS);
      setIsUsingMockData(true);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, []);

  return { brands, isLoading, isUsingMockData, refetch: fetchData };
}

// ============================================================================
// MAIN PAGE
// ============================================================================

export default function BrandsPage() {
  const { brands, isLoading, isUsingMockData, refetch } = useBrandsData();
  const [showCreateModal, setShowCreateModal] = useState(false);

  if (isLoading) {
    return (
      <div className="p-6 flex items-center justify-center min-h-[400px]">
        <div className="text-center">
          <div className="animate-spin w-8 h-8 border-2 border-[var(--color-primary)] border-t-transparent rounded-full mx-auto mb-4" />
          <p className="text-[var(--color-text-secondary)]">Loading brands...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="p-6">
      {/* Header */}
      <div className="flex items-center justify-between mb-8">
        <div>
          <h1 className="font-display text-3xl font-medium tracking-tight text-gradient">
            Brands
          </h1>
          <p className="text-[var(--color-text-secondary)] mt-1 flex items-center gap-2">
            Manage your brands and their category intelligence packs
            {isUsingMockData && (
              <span className="px-2 py-0.5 text-xs bg-[var(--color-warning-subtle)] text-[var(--color-warning)] rounded">
                Demo Mode
              </span>
            )}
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

      {/* Brands List or Empty State */}
      {brands.length > 0 ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {brands.map((brand) => (
            <BrandCard key={brand.id} brand={brand} />
          ))}
        </div>
      ) : (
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
      )}

      {/* Create Modal */}
      {showCreateModal && (
        <CreateBrandModal
          onClose={() => setShowCreateModal(false)}
          onSuccess={refetch}
        />
      )}
    </div>
  );
}

// ============================================================================
// BRAND CARD COMPONENT
// ============================================================================

function BrandCard({ brand }: { brand: Brand }) {
  const formatCategory = (category: string) => {
    return category
      .split('_')
      .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
      .join(' ');
  };

  const formatDate = (dateString: string) => {
    return new Date(dateString).toLocaleDateString('en-IN', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    });
  };

  return (
    <div className="surface p-6 transition-all duration-200 hover:scale-[1.02] hover:border-[var(--color-border)]">
      <div className="flex items-start justify-between mb-4">
        <div className="w-12 h-12 rounded-lg bg-[var(--color-primary-subtle)] flex items-center justify-center">
          <span className="text-xl font-bold text-[var(--color-primary)]">
            {brand.name.charAt(0).toUpperCase()}
          </span>
        </div>
        {brand.cisePackId && (
          <span className="px-2 py-1 text-xs bg-[var(--color-success-subtle)] text-[var(--color-success)] rounded">
            CISE Ready
          </span>
        )}
      </div>

      <h3 className="font-display text-lg font-medium mb-1">{brand.name}</h3>
      <p className="text-sm text-[var(--color-text-muted)] mb-4">
        {formatCategory(brand.category)}
      </p>

      <div className="flex flex-wrap gap-1 mb-4">
        {brand.targetGeo.slice(0, 3).map((geo) => (
          <span
            key={geo}
            className="px-2 py-0.5 text-xs bg-[var(--color-surface-2)] rounded"
          >
            {formatCategory(geo)}
          </span>
        ))}
        {brand.targetGeo.length > 3 && (
          <span className="px-2 py-0.5 text-xs text-[var(--color-text-muted)]">
            +{brand.targetGeo.length - 3} more
          </span>
        )}
      </div>

      <div className="flex items-center justify-between text-xs text-[var(--color-text-muted)]">
        <span>Created {formatDate(brand.createdAt)}</span>
        {brand.metaAdAccountId && (
          <span className="flex items-center gap-1">
            <svg className="w-3 h-3" fill="currentColor" viewBox="0 0 24 24">
              <path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm0 18c-4.41 0-8-3.59-8-8s3.59-8 8-8 8 3.59 8 8-3.59 8-8 8z"/>
            </svg>
            Meta Connected
          </span>
        )}
      </div>
    </div>
  );
}

function CreateBrandModal({ onClose, onSuccess }: { onClose: () => void; onSuccess?: () => void }) {
  const [name, setName] = useState('');
  const [category, setCategory] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);

    try {
      const response = await createBrand({
        name,
        category,
        targetGeo: ['pan_india'], // Default target geo
      });

      if (response.success) {
        onSuccess?.();
        onClose();
      } else {
        setError(response.error || 'Failed to create brand');
      }
    } catch {
      setError('Network error - please try again');
    } finally {
      setLoading(false);
    }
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

          {error && (
            <div className="mb-4 p-3 bg-[var(--color-error-subtle)] text-[var(--color-error)] rounded-lg text-sm">
              {error}
            </div>
          )}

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
