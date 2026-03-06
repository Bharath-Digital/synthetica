'use client';

import { useEffect, useRef, useState } from 'react';

function scrollToSection(id: string) {
  const element = document.getElementById(id);
  if (element) {
    element.scrollIntoView({ behavior: 'smooth' });
  }
}

function Navbar() {
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    const handleScroll = () => {
      setScrolled(window.scrollY > 50);
    };
    window.addEventListener('scroll', handleScroll);
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  return (
    <nav
      className={`fixed top-0 left-0 right-0 z-50 transition-all duration-300 ${
        scrolled ? 'bg-background/95 backdrop-blur-sm border-b border-border' : ''
      }`}
    >
      <div className="max-w-7xl mx-auto px-6 py-4 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-primary to-secondary flex items-center justify-center">
            <span className="text-white font-bold text-sm">S</span>
          </div>
          <span className="text-xl font-bold text-text-primary">Synthetica</span>
        </div>
        <div className="hidden md:flex items-center gap-8">
          <button
            onClick={() => scrollToSection('how-it-works')}
            className="text-text-secondary hover:text-text-primary transition-colors"
          >
            How It Works
          </button>
          <button
            onClick={() => scrollToSection('features')}
            className="text-text-secondary hover:text-text-primary transition-colors"
          >
            Features
          </button>
          <button
            onClick={() => scrollToSection('pricing')}
            className="text-text-secondary hover:text-text-primary transition-colors"
          >
            Pricing
          </button>
          <a
            href="/dashboard"
            className="btn btn-primary px-6"
          >
            Login
          </a>
        </div>
      </div>
    </nav>
  );
}

function HeroSection() {
  return (
    <section className="relative min-h-screen flex items-center justify-center px-6 pt-20 overflow-hidden">
      {/* Background gradient effects */}
      <div className="absolute inset-0 overflow-hidden">
        <div className="absolute top-1/4 left-1/4 w-96 h-96 bg-primary/20 rounded-full blur-3xl" />
        <div className="absolute bottom-1/4 right-1/4 w-96 h-96 bg-secondary/20 rounded-full blur-3xl" />
      </div>

      <div className="relative max-w-5xl mx-auto text-center">
        <div className="inline-block px-4 py-2 rounded-full border border-border bg-card/50 mb-8">
          <span className="text-text-secondary text-sm">
            Built for Indian D2C brands
          </span>
        </div>

        <h1 className="text-5xl md:text-7xl font-bold mb-6 leading-tight">
          <span className="text-text-primary">Stop guessing.</span>
          <br />
          <span className="gradient-text">Start knowing.</span>
        </h1>

        <p className="text-xl md:text-2xl text-text-secondary mb-12 max-w-3xl mx-auto leading-relaxed">
          The creative strategy engine that tells you what ad to make — before you make it.
        </p>

        <div className="flex flex-col sm:flex-row gap-4 justify-center">
          <a
            href="/dashboard"
            className="btn btn-primary px-8 py-4 text-lg"
          >
            Start Free Trial
          </a>
          <button
            onClick={() => scrollToSection('how-it-works')}
            className="btn btn-secondary px-8 py-4 text-lg"
          >
            See Demo
          </button>
        </div>

        <div className="mt-20 flex items-center justify-center gap-12 text-text-muted">
          <div className="text-center">
            <div className="text-3xl font-bold text-text-primary">10M+</div>
            <div className="text-sm">Data points</div>
          </div>
          <div className="text-center">
            <div className="text-3xl font-bold text-text-primary">85%</div>
            <div className="text-sm">Prediction accuracy</div>
          </div>
          <div className="text-center">
            <div className="text-3xl font-bold text-text-primary">40%</div>
            <div className="text-sm">Wasted spend recovered</div>
          </div>
        </div>
      </div>
    </section>
  );
}

function ProblemSection() {
  const painPoints = [
    {
      title: 'Guesswork-driven creatives',
      description: 'Your team spends weeks on campaigns that bomb because nobody actually asked the consumer.',
      icon: '🎯',
    },
    {
      title: 'Expensive iteration cycles',
      description: 'You learn what works only after burning through budget on failed experiments.',
      icon: '💸',
    },
    {
      title: 'Disconnected from India',
      description: 'Western ad frameworks miss the nuances of Indian consumer psychology and regional preferences.',
      icon: '🇮🇳',
    },
  ];

  return (
    <section className="py-32 px-6 relative">
      <div className="max-w-6xl mx-auto">
        <div className="text-center mb-16">
          <h2 className="text-4xl md:text-5xl font-bold text-text-primary mb-6">
            Indian D2C brands waste{' '}
            <span className="gradient-text">40% of ad spend</span>{' '}
            on creatives that underperform.
          </h2>
          <p className="text-xl text-text-secondary max-w-2xl mx-auto">
            It&apos;s not because your creative team isn&apos;t talented. It&apos;s because you&apos;re making decisions without data.
          </p>
        </div>

        <div className="grid md:grid-cols-3 gap-8">
          {painPoints.map((point, index) => (
            <div
              key={index}
              className="card group hover:border-primary/50 transition-all duration-300"
            >
              <div className="text-4xl mb-4">{point.icon}</div>
              <h3 className="text-xl font-bold text-text-primary mb-3">
                {point.title}
              </h3>
              <p className="text-text-secondary">{point.description}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

function HowItWorksSection() {
  const steps = [
    {
      number: '01',
      title: 'CISE Intelligence',
      subtitle: 'Consumer Intelligence Scraping & Extraction',
      description: 'We scrape millions of reviews, forums, and social conversations across India to build a real-time picture of what your consumers actually want.',
      icon: '🔍',
    },
    {
      number: '02',
      title: 'Demographics',
      subtitle: 'Population-weighted calibration',
      description: 'Using HCES, TRAI, and RBI data, we calibrate personas to represent real Indian consumer segments — not made-up marketing archetypes.',
      icon: '📊',
    },
    {
      number: '03',
      title: 'TAFP Matrix',
      subtitle: 'Theme × Angle × Format × Persona',
      description: 'Our AI generates a multidimensional strategy matrix scoring every possible creative approach against consumer receptivity.',
      icon: '🧮',
    },
    {
      number: '04',
      title: 'Brief Cards',
      subtitle: 'Production-ready creative briefs',
      description: 'Get detailed briefs with headlines, hooks, visual direction, and tone — ready to hand directly to your creative team.',
      icon: '📝',
    },
  ];

  return (
    <section id="how-it-works" className="py-32 px-6 bg-card/30">
      <div className="max-w-6xl mx-auto">
        <div className="text-center mb-20">
          <h2 className="text-4xl md:text-5xl font-bold text-text-primary mb-6">
            How Synthetica works
          </h2>
          <p className="text-xl text-text-secondary max-w-2xl mx-auto">
            From raw consumer intelligence to production-ready creative briefs in minutes.
          </p>
        </div>

        <div className="space-y-8">
          {steps.map((step, index) => (
            <div
              key={index}
              className="card flex flex-col md:flex-row gap-8 items-start group hover:border-primary/50 transition-all duration-300"
            >
              <div className="flex-shrink-0 w-20 h-20 rounded-2xl bg-gradient-to-br from-primary/20 to-secondary/20 flex items-center justify-center text-4xl">
                {step.icon}
              </div>
              <div className="flex-1">
                <div className="flex items-center gap-4 mb-3">
                  <span className="text-sm font-mono text-primary">{step.number}</span>
                  <h3 className="text-2xl font-bold text-text-primary">{step.title}</h3>
                </div>
                <p className="text-primary/80 font-medium mb-2">{step.subtitle}</p>
                <p className="text-text-secondary text-lg">{step.description}</p>
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

function FeaturesSection() {
  const features = [
    {
      title: 'CISE Intelligence',
      description: 'Real-time scraping of Amazon, Flipkart, Reddit, YouTube, and 50+ Indian platforms. Extract pain points, desires, objections, and triggers.',
      icon: '🔍',
      gradient: 'from-purple-500 to-pink-500',
    },
    {
      title: 'Demographic Calibration',
      description: 'Population-weighted personas using HCES consumption data, TRAI telecom statistics, and RBI consumer confidence indices.',
      icon: '📊',
      gradient: 'from-cyan-500 to-blue-500',
    },
    {
      title: 'Strategy Matrix',
      description: 'TAFP (Theme × Angle × Format × Persona) matrix that scores every creative permutation for maximum impact.',
      icon: '🧮',
      gradient: 'from-green-500 to-emerald-500',
    },
    {
      title: 'Prediction Engine',
      description: 'AI jury of calibrated personas votes on each creative approach. Get percentile rankings and confidence scores.',
      icon: '🎯',
      gradient: 'from-orange-500 to-red-500',
    },
    {
      title: 'Shadow Mode',
      description: 'Connect your Meta ad account for performance feedback loops. Continuously calibrate predictions against real results.',
      icon: '👥',
      gradient: 'from-violet-500 to-purple-500',
    },
    {
      title: 'Compliance Check',
      description: 'Automatic screening for ASCI guidelines, platform policies, and cultural sensitivity. Stay compliant by default.',
      icon: '✅',
      gradient: 'from-teal-500 to-cyan-500',
    },
  ];

  return (
    <section id="features" className="py-32 px-6">
      <div className="max-w-6xl mx-auto">
        <div className="text-center mb-20">
          <h2 className="text-4xl md:text-5xl font-bold text-text-primary mb-6">
            Everything you need to
            <br />
            <span className="gradient-text">make winning creatives</span>
          </h2>
          <p className="text-xl text-text-secondary max-w-2xl mx-auto">
            A complete creative intelligence platform built specifically for the Indian market.
          </p>
        </div>

        <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-8">
          {features.map((feature, index) => (
            <div
              key={index}
              className="card group hover:border-primary/50 transition-all duration-300 hover:translate-y-[-4px]"
            >
              <div
                className={`w-12 h-12 rounded-xl bg-gradient-to-br ${feature.gradient} flex items-center justify-center text-2xl mb-6`}
              >
                {feature.icon}
              </div>
              <h3 className="text-xl font-bold text-text-primary mb-3">
                {feature.title}
              </h3>
              <p className="text-text-secondary">{feature.description}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

function PricingSection() {
  const plans = [
    {
      name: 'Intelligence',
      price: '10,000',
      period: '/month',
      description: 'Consumer intelligence and insights for growing brands',
      features: [
        'CISE pack for 1 category',
        'Monthly intelligence reports',
        'Basic demographic overlays',
        'Email support',
        '5 strategy sessions/month',
      ],
      cta: 'Start Free Trial',
      highlighted: false,
    },
    {
      name: 'Strategy',
      price: '40,000',
      period: '/month',
      description: 'Full strategy engine for serious D2C brands',
      features: [
        'CISE pack for 3 categories',
        'Unlimited strategy sessions',
        'TAFP Matrix generation',
        'Production-ready brief cards',
        'Shadow Mode (Meta integration)',
        'Priority support',
        'Demographic calibration',
        'Prediction engine access',
      ],
      cta: 'Start Free Trial',
      highlighted: true,
    },
    {
      name: 'Agency',
      price: '30,000',
      period: '/brand/month',
      description: 'For agencies managing multiple D2C brands',
      features: [
        'Everything in Strategy',
        'Multi-brand dashboard',
        'White-label reports',
        'Agency analytics',
        'Dedicated success manager',
        'Custom integrations',
        'API access',
      ],
      cta: 'Contact Sales',
      highlighted: false,
    },
  ];

  return (
    <section id="pricing" className="py-32 px-6 bg-card/30">
      <div className="max-w-6xl mx-auto">
        <div className="text-center mb-20">
          <h2 className="text-4xl md:text-5xl font-bold text-text-primary mb-6">
            Simple, transparent pricing
          </h2>
          <p className="text-xl text-text-secondary max-w-2xl mx-auto">
            Start with a 14-day free trial. No credit card required.
          </p>
        </div>

        <div className="grid md:grid-cols-3 gap-8">
          {plans.map((plan, index) => (
            <div
              key={index}
              className={`card relative ${
                plan.highlighted
                  ? 'border-primary bg-gradient-to-b from-primary/10 to-transparent'
                  : ''
              }`}
            >
              {plan.highlighted && (
                <div className="absolute -top-4 left-1/2 -translate-x-1/2 px-4 py-1 bg-gradient-to-r from-primary to-secondary rounded-full text-white text-sm font-medium">
                  Most Popular
                </div>
              )}
              <div className="mb-6">
                <h3 className="text-2xl font-bold text-text-primary mb-2">
                  {plan.name}
                </h3>
                <p className="text-text-secondary text-sm">{plan.description}</p>
              </div>
              <div className="mb-8">
                <span className="text-4xl font-bold text-text-primary">
                  ₹{plan.price}
                </span>
                <span className="text-text-muted">{plan.period}</span>
              </div>
              <ul className="space-y-4 mb-8">
                {plan.features.map((feature, i) => (
                  <li key={i} className="flex items-start gap-3">
                    <span className="text-success mt-0.5">✓</span>
                    <span className="text-text-secondary">{feature}</span>
                  </li>
                ))}
              </ul>
              <a
                href="/dashboard"
                className={`w-full btn ${
                  plan.highlighted ? 'btn-primary' : 'btn-secondary'
                } py-3`}
              >
                {plan.cta}
              </a>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

function SocialProofSection() {
  const testimonials = [
    {
      quote: 'Synthetica changed how we approach creative strategy. We went from 30% hit rate to 70% in three months.',
      author: 'Marketing Head',
      company: 'Leading D2C Skincare Brand',
      avatar: '👩‍💼',
    },
    {
      quote: 'The CISE insights alone are worth the subscription. We finally understand what our customers actually want.',
      author: 'Founder',
      company: 'Fast-growing FMCG Startup',
      avatar: '👨‍💻',
    },
    {
      quote: 'We manage 15 brands and Synthetica is our secret weapon. The agency plan pays for itself 10x over.',
      author: 'Creative Director',
      company: 'Performance Marketing Agency',
      avatar: '👨‍🎨',
    },
  ];

  return (
    <section className="py-32 px-6">
      <div className="max-w-6xl mx-auto">
        <div className="text-center mb-8">
          <h2 className="text-4xl md:text-5xl font-bold text-text-primary mb-6">
            Built for Indian brands
          </h2>
          <p className="text-xl text-text-secondary max-w-2xl mx-auto">
            Powered by real consumer intelligence from{' '}
            <span className="text-primary font-semibold">10M+ data points</span> across India.
          </p>
        </div>

        <div className="grid md:grid-cols-3 gap-8 mt-16">
          {testimonials.map((testimonial, index) => (
            <div key={index} className="card">
              <div className="text-4xl mb-4">{testimonial.avatar}</div>
              <p className="text-text-secondary mb-6 italic">
                &ldquo;{testimonial.quote}&rdquo;
              </p>
              <div>
                <div className="font-bold text-text-primary">{testimonial.author}</div>
                <div className="text-text-muted text-sm">{testimonial.company}</div>
              </div>
            </div>
          ))}
        </div>

        <div className="mt-20 text-center">
          <div className="inline-flex items-center gap-8 px-8 py-4 rounded-2xl border border-border bg-card/50">
            <div className="flex items-center gap-2">
              <span className="text-2xl">🏢</span>
              <span className="text-text-secondary">Trusted by 50+ brands</span>
            </div>
            <div className="w-px h-8 bg-border" />
            <div className="flex items-center gap-2">
              <span className="text-2xl">📊</span>
              <span className="text-text-secondary">₹10Cr+ ad spend optimized</span>
            </div>
            <div className="w-px h-8 bg-border hidden md:block" />
            <div className="hidden md:flex items-center gap-2">
              <span className="text-2xl">🎯</span>
              <span className="text-text-secondary">85% prediction accuracy</span>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

function CTASection() {
  const [email, setEmail] = useState('');

  return (
    <section className="py-32 px-6 relative overflow-hidden">
      {/* Background effects */}
      <div className="absolute inset-0">
        <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[600px] h-[600px] bg-gradient-to-br from-primary/30 to-secondary/30 rounded-full blur-3xl" />
      </div>

      <div className="relative max-w-4xl mx-auto text-center">
        <h2 className="text-4xl md:text-5xl font-bold text-text-primary mb-6">
          Get your first strategy session{' '}
          <span className="gradient-text">free</span>
        </h2>
        <p className="text-xl text-text-secondary mb-12 max-w-2xl mx-auto">
          Enter your email and we&apos;ll set up a personalized demo with CISE insights for your category.
        </p>

        <div className="flex flex-col sm:flex-row gap-4 justify-center max-w-lg mx-auto">
          <input
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="Enter your email"
            className="flex-1 px-6 py-4 bg-card border border-border rounded-xl focus:border-primary focus:ring-1 focus:ring-primary outline-none transition-colors text-text-primary placeholder:text-text-muted"
          />
          <button className="btn btn-primary px-8 py-4 text-lg whitespace-nowrap">
            Get Started
          </button>
        </div>

        <p className="text-text-muted text-sm mt-6">
          No credit card required. Start seeing results in 24 hours.
        </p>
      </div>
    </section>
  );
}

function Footer() {
  const links = {
    Product: ['Features', 'Pricing', 'API', 'Documentation'],
    Company: ['About', 'Blog', 'Careers', 'Contact'],
    Legal: ['Privacy Policy', 'Terms of Service', 'Cookie Policy'],
  };

  return (
    <footer className="py-16 px-6 border-t border-border">
      <div className="max-w-6xl mx-auto">
        <div className="grid md:grid-cols-4 gap-12 mb-12">
          <div>
            <div className="flex items-center gap-2 mb-4">
              <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-primary to-secondary flex items-center justify-center">
                <span className="text-white font-bold text-sm">S</span>
              </div>
              <span className="text-xl font-bold text-text-primary">Synthetica</span>
            </div>
            <p className="text-text-secondary text-sm mb-4">
              The creative strategy engine built for Indian D2C brands.
            </p>
            <div className="text-text-muted text-sm">
              A product by <span className="text-text-primary">Bharath Digital</span>
            </div>
          </div>

          {Object.entries(links).map(([category, items]) => (
            <div key={category}>
              <h4 className="font-bold text-text-primary mb-4">{category}</h4>
              <ul className="space-y-3">
                {items.map((item) => (
                  <li key={item}>
                    <a
                      href="#"
                      className="text-text-secondary hover:text-text-primary transition-colors text-sm"
                    >
                      {item}
                    </a>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>

        <div className="pt-8 border-t border-border flex flex-col md:flex-row justify-between items-center gap-4">
          <p className="text-text-muted text-sm">
            © {new Date().getFullYear()} Bharath Digital. All rights reserved.
          </p>
          <div className="flex items-center gap-6">
            <a href="#" className="text-text-secondary hover:text-text-primary transition-colors">
              Twitter
            </a>
            <a href="#" className="text-text-secondary hover:text-text-primary transition-colors">
              LinkedIn
            </a>
            <a href="#" className="text-text-secondary hover:text-text-primary transition-colors">
              GitHub
            </a>
          </div>
        </div>
      </div>
    </footer>
  );
}

export default function LandingPage() {
  return (
    <>
      <Navbar />
      <main>
        <HeroSection />
        <ProblemSection />
        <HowItWorksSection />
        <FeaturesSection />
        <PricingSection />
        <SocialProofSection />
        <CTASection />
      </main>
      <Footer />
    </>
  );
}
