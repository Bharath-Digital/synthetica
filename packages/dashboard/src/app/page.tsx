'use client';

import { useState } from 'react';
import Link from 'next/link';
import { supabase } from '@/lib/supabase';

export default function LandingPage() {
  const [email, setEmail] = useState('');
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const handleMagicLink = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setMessage(null);

    const { error } = await supabase.auth.signInWithOtp({
      email,
      options: {
        emailRedirectTo: `${window.location.origin}/dashboard`,
      },
    });

    if (error) {
      setMessage({ type: 'error', text: error.message });
    } else {
      setMessage({ type: 'success', text: 'Check your email for the magic link!' });
    }

    setLoading(false);
  };

  const handleGoogleSignIn = async () => {
    setLoading(true);
    const { error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: {
        redirectTo: `${window.location.origin}/dashboard`,
      },
    });

    if (error) {
      setMessage({ type: 'error', text: error.message });
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen">
      {/* ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
       * NAVIGATION
       * ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━ */}
      <nav className="fixed top-0 left-0 right-0 z-50 border-b border-[--color-border-subtle] bg-[--color-background]/90 backdrop-blur-sm">
        <div className="max-w-7xl mx-auto px-6 h-16 flex items-center justify-between">
          <Link href="/" className="flex items-center gap-3 group">
            <div className="w-9 h-9 rounded-lg bg-[--color-primary] flex items-center justify-center transition-transform group-hover:scale-105">
              <span className="text-[--color-text-inverted] font-bold text-lg font-display">S</span>
            </div>
            <span className="text-xl font-display font-medium text-[--color-text-primary]">
              Synthetica
            </span>
          </Link>

          <div className="flex items-center gap-8">
            <Link
              href="#features"
              className="text-sm text-[--color-text-secondary] hover:text-[--color-text-primary] transition-colors"
            >
              Features
            </Link>
            <Link
              href="#pricing"
              className="text-sm text-[--color-text-secondary] hover:text-[--color-text-primary] transition-colors"
            >
              Pricing
            </Link>
            <button
              onClick={handleGoogleSignIn}
              className="btn btn-primary text-sm"
            >
              Get Started
            </button>
          </div>
        </div>
      </nav>

      {/* ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
       * HERO SECTION
       * ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━ */}
      <section className="pt-32 pb-24 px-6">
        <div className="max-w-5xl mx-auto">
          {/* Eyebrow */}
          <div className="flex items-center gap-3 mb-8">
            <span className="badge badge-primary uppercase tracking-wider text-xs">
              Now in Beta
            </span>
            <span className="text-[--color-text-muted] text-sm">
              Built for Indian advertisers
            </span>
          </div>

          {/* Main headline */}
          <h1 className="font-display text-5xl sm:text-6xl lg:text-7xl font-medium leading-[1.1] tracking-tight mb-8">
            <span className="text-[--color-text-primary]">Creative strategy</span>
            <br />
            <span className="text-gradient">that actually converts</span>
          </h1>

          {/* Subheadline */}
          <p className="text-xl text-[--color-text-secondary] max-w-2xl mb-12 leading-relaxed">
            Transform raw consumer intelligence into production-ready creative briefs.
            Know exactly what to say, how to say it, and who to say it to.
          </p>

          {/* CTA Group */}
          <div className="flex flex-col sm:flex-row gap-4 mb-16">
            <button
              onClick={handleGoogleSignIn}
              disabled={loading}
              className="btn btn-primary px-8 py-4 text-base"
            >
              <svg className="w-5 h-5" viewBox="0 0 24 24" fill="currentColor">
                <path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
                <path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
                <path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" />
                <path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" />
              </svg>
              Continue with Google
            </button>
            <Link
              href="#features"
              className="btn btn-secondary px-8 py-4 text-base"
            >
              See how it works
            </Link>
          </div>

          {/* Social proof */}
          <div className="flex items-center gap-8 text-sm text-[--color-text-muted]">
            <div className="flex items-center gap-2">
              <span className="text-[--color-primary] font-semibold tabular-nums">50+</span>
              <span>brands onboarded</span>
            </div>
            <div className="w-px h-4 bg-[--color-border]" />
            <div className="flex items-center gap-2">
              <span className="text-[--color-primary] font-semibold tabular-nums">2.4L+</span>
              <span>consumer insights processed</span>
            </div>
            <div className="w-px h-4 bg-[--color-border]" />
            <div className="flex items-center gap-2">
              <span className="text-[--color-primary] font-semibold tabular-nums">18%</span>
              <span>avg. CTR lift</span>
            </div>
          </div>
        </div>
      </section>

      {/* ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
       * FEATURES SECTION
       * ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━ */}
      <section id="features" className="py-24 px-6 bg-[--color-surface-1]">
        <div className="max-w-6xl mx-auto">
          <div className="max-w-2xl mb-16">
            <h2 className="font-display text-3xl sm:text-4xl font-medium text-[--color-text-primary] mb-4">
              From chaos to clarity in three steps
            </h2>
            <p className="text-lg text-[--color-text-secondary]">
              We scrape, analyze, and strategize so you can focus on creating.
            </p>
          </div>

          <div className="grid md:grid-cols-3 gap-8">
            {/* Feature 1 */}
            <div className="group">
              <div className="w-12 h-12 rounded-lg bg-[--color-primary-subtle] flex items-center justify-center mb-6">
                <span className="text-[--color-primary] font-display text-xl font-semibold">1</span>
              </div>
              <h3 className="font-display text-xl font-medium text-[--color-text-primary] mb-3">
                CISE Intelligence Packs
              </h3>
              <p className="text-[--color-text-secondary] leading-relaxed">
                We scrape reviews, forums, and social to extract pain points, desires, objections,
                and triggers. Real language from real Indians.
              </p>
            </div>

            {/* Feature 2 */}
            <div className="group">
              <div className="w-12 h-12 rounded-lg bg-[--color-primary-subtle] flex items-center justify-center mb-6">
                <span className="text-[--color-primary] font-display text-xl font-semibold">2</span>
              </div>
              <h3 className="font-display text-xl font-medium text-[--color-text-primary] mb-3">
                TAFP Matrix Strategy
              </h3>
              <p className="text-[--color-text-secondary] leading-relaxed">
                Theme × Angle × Format × Persona. We test every combination and tell you exactly
                which creative concepts to produce, revise, or kill.
              </p>
            </div>

            {/* Feature 3 */}
            <div className="group">
              <div className="w-12 h-12 rounded-lg bg-[--color-primary-subtle] flex items-center justify-center mb-6">
                <span className="text-[--color-primary] font-display text-xl font-semibold">3</span>
              </div>
              <h3 className="font-display text-xl font-medium text-[--color-text-primary] mb-3">
                Production-Ready Briefs
              </h3>
              <p className="text-[--color-text-secondary] leading-relaxed">
                Hooks, key messages, dos and don&apos;ts, visual direction, language tips.
                Everything your creative team needs to execute flawlessly.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
       * PRICING SECTION
       * ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━ */}
      <section id="pricing" className="py-24 px-6">
        <div className="max-w-5xl mx-auto">
          <div className="text-center mb-16">
            <h2 className="font-display text-3xl sm:text-4xl font-medium text-[--color-text-primary] mb-4">
              Simple, transparent pricing
            </h2>
            <p className="text-lg text-[--color-text-secondary]">
              Start free. Scale as you grow.
            </p>
          </div>

          <div className="grid md:grid-cols-3 gap-6">
            {/* Free tier */}
            <div className="surface p-8">
              <div className="mb-6">
                <h3 className="font-display text-xl font-medium text-[--color-text-primary] mb-2">
                  Starter
                </h3>
                <p className="text-sm text-[--color-text-muted]">For trying things out</p>
              </div>
              <div className="mb-8">
                <span className="font-display text-4xl font-medium text-[--color-text-primary]">Free</span>
              </div>
              <ul className="space-y-3 mb-8 text-sm text-[--color-text-secondary]">
                <li className="flex items-center gap-3">
                  <svg className="w-4 h-4 text-[--color-success]" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                  </svg>
                  2 strategy sessions/month
                </li>
                <li className="flex items-center gap-3">
                  <svg className="w-4 h-4 text-[--color-success]" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                  </svg>
                  1 brand
                </li>
                <li className="flex items-center gap-3">
                  <svg className="w-4 h-4 text-[--color-success]" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                  </svg>
                  Basic CISE pack
                </li>
              </ul>
              <button className="btn btn-secondary w-full">Get Started</button>
            </div>

            {/* Pro tier */}
            <div className="surface-elevated p-8 ring-2 ring-[--color-primary] relative">
              <div className="absolute -top-3 left-1/2 -translate-x-1/2">
                <span className="badge badge-primary uppercase text-xs tracking-wider">Most Popular</span>
              </div>
              <div className="mb-6">
                <h3 className="font-display text-xl font-medium text-[--color-text-primary] mb-2">
                  Intelligence
                </h3>
                <p className="text-sm text-[--color-text-muted]">For growing brands</p>
              </div>
              <div className="mb-8">
                <span className="font-display text-4xl font-medium text-[--color-text-primary]">₹15K</span>
                <span className="text-[--color-text-muted]">/month</span>
              </div>
              <ul className="space-y-3 mb-8 text-sm text-[--color-text-secondary]">
                <li className="flex items-center gap-3">
                  <svg className="w-4 h-4 text-[--color-success]" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                  </svg>
                  10 strategy sessions/month
                </li>
                <li className="flex items-center gap-3">
                  <svg className="w-4 h-4 text-[--color-success]" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                  </svg>
                  5 brands
                </li>
                <li className="flex items-center gap-3">
                  <svg className="w-4 h-4 text-[--color-success]" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                  </svg>
                  Full CISE intelligence
                </li>
                <li className="flex items-center gap-3">
                  <svg className="w-4 h-4 text-[--color-success]" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                  </svg>
                  Shadow mode testing
                </li>
              </ul>
              <button className="btn btn-primary w-full">Start Free Trial</button>
            </div>

            {/* Enterprise tier */}
            <div className="surface p-8">
              <div className="mb-6">
                <h3 className="font-display text-xl font-medium text-[--color-text-primary] mb-2">
                  Enterprise
                </h3>
                <p className="text-sm text-[--color-text-muted]">For agencies & large brands</p>
              </div>
              <div className="mb-8">
                <span className="font-display text-4xl font-medium text-[--color-text-primary]">Custom</span>
              </div>
              <ul className="space-y-3 mb-8 text-sm text-[--color-text-secondary]">
                <li className="flex items-center gap-3">
                  <svg className="w-4 h-4 text-[--color-success]" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                  </svg>
                  Unlimited sessions
                </li>
                <li className="flex items-center gap-3">
                  <svg className="w-4 h-4 text-[--color-success]" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                  </svg>
                  Unlimited brands
                </li>
                <li className="flex items-center gap-3">
                  <svg className="w-4 h-4 text-[--color-success]" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                  </svg>
                  API access
                </li>
                <li className="flex items-center gap-3">
                  <svg className="w-4 h-4 text-[--color-success]" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                  </svg>
                  Dedicated support
                </li>
              </ul>
              <button className="btn btn-secondary w-full">Contact Sales</button>
            </div>
          </div>
        </div>
      </section>

      {/* ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
       * AUTH SECTION
       * ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━ */}
      <section className="py-24 px-6 bg-[--color-surface-1]">
        <div className="max-w-md mx-auto">
          <div className="text-center mb-8">
            <h2 className="font-display text-2xl font-medium text-[--color-text-primary] mb-2">
              Ready to transform your creative strategy?
            </h2>
            <p className="text-[--color-text-secondary]">
              Start free, no credit card required.
            </p>
          </div>

          <div className="surface-elevated p-8">
            {/* Google Sign In */}
            <button
              onClick={handleGoogleSignIn}
              disabled={loading}
              className="btn btn-secondary w-full mb-6 py-3"
            >
              <svg className="w-5 h-5" viewBox="0 0 24 24" fill="currentColor">
                <path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
                <path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
                <path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" />
                <path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" />
              </svg>
              Continue with Google
            </button>

            <div className="relative mb-6">
              <div className="absolute inset-0 flex items-center">
                <div className="w-full border-t border-[--color-border]" />
              </div>
              <div className="relative flex justify-center text-sm">
                <span className="bg-[--color-surface-2] px-3 text-[--color-text-muted]">
                  or use email
                </span>
              </div>
            </div>

            {/* Magic Link Form */}
            <form onSubmit={handleMagicLink}>
              <label htmlFor="email" className="block text-sm font-medium text-[--color-text-secondary] mb-2">
                Work email
              </label>
              <input
                id="email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@company.com"
                required
                className="input mb-4"
              />
              <button
                type="submit"
                disabled={loading}
                className="btn btn-primary w-full py-3"
              >
                {loading ? 'Sending...' : 'Send magic link'}
              </button>
            </form>

            {/* Message */}
            {message && (
              <div
                className={`mt-4 p-3 rounded-lg text-sm ${
                  message.type === 'success'
                    ? 'bg-[--color-success-subtle] text-[--color-success]'
                    : 'bg-[--color-error-subtle] text-[--color-error]'
                }`}
              >
                {message.text}
              </div>
            )}
          </div>

          <p className="text-center text-[--color-text-muted] text-sm mt-6">
            By signing in, you agree to our Terms of Service and Privacy Policy
          </p>
        </div>
      </section>

      {/* ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
       * FOOTER
       * ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━ */}
      <footer className="py-12 px-6 border-t border-[--color-border-subtle]">
        <div className="max-w-6xl mx-auto flex flex-col md:flex-row items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-lg bg-[--color-primary] flex items-center justify-center">
              <span className="text-[--color-text-inverted] font-bold font-display">S</span>
            </div>
            <span className="font-display font-medium text-[--color-text-primary]">
              Synthetica
            </span>
          </div>
          <p className="text-sm text-[--color-text-muted]">
            Built by Bharath Digital. Made in India.
          </p>
        </div>
      </footer>
    </div>
  );
}
