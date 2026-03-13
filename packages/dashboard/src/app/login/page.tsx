'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { useAuth } from '@/lib/auth';

export default function LoginPage() {
  const router = useRouter();
  const { signIn, signInWithGoogle, isLoading } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setIsSubmitting(true);

    const result = await signIn(email, password);

    if (result.success) {
      router.push('/dashboard');
    } else {
      setError(result.error || 'Failed to sign in');
      setIsSubmitting(false);
    }
  }

  async function handleGoogleSignIn() {
    setError(null);
    const result = await signInWithGoogle();
    if (!result.success) {
      setError(result.error || 'Failed to sign in with Google');
    }
  }

  const buttonDisabled = isSubmitting || isLoading;

  return (
    <div className="min-h-screen flex items-center justify-center px-4">
      <div className="w-full max-w-md">
        <div className="text-center mb-8">
          <h1 className="text-3xl font-display font-medium text-gradient mb-2">
            Welcome back
          </h1>
          <p className="text-[var(--color-text-secondary)]">
            Sign in to your Synthetica account
          </p>
        </div>

        <div className="surface p-8">
          {error && (
            <div className="mb-6 p-4 rounded-lg bg-[var(--color-error-subtle)] border border-[var(--color-error)] text-[var(--color-error)] text-sm">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label
                htmlFor="email"
                className="block text-sm font-medium text-[var(--color-text-secondary)] mb-2"
              >
                Email
              </label>
              <input
                id="email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="input"
                placeholder="you@company.com"
                required
                autoComplete="email"
                disabled={buttonDisabled}
              />
            </div>

            <div>
              <label
                htmlFor="password"
                className="block text-sm font-medium text-[var(--color-text-secondary)] mb-2"
              >
                Password
              </label>
              <input
                id="password"
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="input"
                placeholder="Enter your password"
                required
                autoComplete="current-password"
                disabled={buttonDisabled}
              />
            </div>

            <div className="flex items-center justify-between text-sm">
              <Link
                href="/signup"
                className="text-[var(--color-primary)] hover:text-[var(--color-primary-hover)]"
              >
                Create account
              </Link>
              <Link
                href="/forgot-password"
                className="text-[var(--color-text-muted)] hover:text-[var(--color-text-secondary)]"
              >
                Forgot password?
              </Link>
            </div>

            <button
              type="submit"
              disabled={buttonDisabled}
              className="btn btn-primary w-full py-3 mt-2 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {isSubmitting ? 'Signing in...' : 'Sign in'}
            </button>
          </form>

          {/* Google OAuth — requires GCP credentials to be configured in Supabase */}
          {/* Uncomment when Google OAuth is enabled:
          <div className="relative my-6">
            <div className="absolute inset-0 flex items-center">
              <div className="w-full border-t border-[var(--color-border)]" />
            </div>
            <div className="relative flex justify-center text-sm">
              <span className="px-4 bg-[var(--color-surface-1)] text-[var(--color-text-muted)]">
                or continue with
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={handleGoogleSignIn}
            disabled={buttonDisabled}
            className="btn btn-secondary w-full py-3 disabled:opacity-50 disabled:cursor-not-allowed"
          >
            Continue with Google
          </button>
          */}
        </div>

        <p className="mt-6 text-center text-sm text-[var(--color-text-muted)]">
          Don&apos;t have an account?{' '}
          <Link
            href="/signup"
            className="text-[var(--color-primary)] hover:text-[var(--color-primary-hover)]"
          >
            Sign up for free
          </Link>
        </p>
      </div>
    </div>
  );
}
