'use client';

import { useState, useEffect } from 'react';
import { generateCreativeAssets, getCreativeAssets } from '@/lib/api';
import type { CreativeAssetRecord } from '@/lib/api';

// ============================================================================
// TYPES
// ============================================================================

type TabId = 'copy' | 'image' | 'video' | 'social';
type Language = 'en' | 'hi' | 'ta' | 'te' | 'kn' | 'ml' | 'bn' | 'mr' | 'gu';

interface Variant {
  id: string;
  label: string;
  score: number;
  copy: {
    headline: string;
    body: string;
    cta: string;
  };
  imagePrompt: string;
  videoScript: string;
  socialCaptions: {
    instagram: string;
    facebook: string;
    twitter: string;
  };
}

interface FestivalConfig {
  id: string;
  name: string;
  emoji: string;
  colors: string[];
  keywords: string[];
}

// ============================================================================
// CONSTANTS
// ============================================================================

const TABS: { id: TabId; label: string; icon: string }[] = [
  { id: 'copy', label: 'Copy', icon: '✍️' },
  { id: 'image', label: 'Image Prompts', icon: '🎨' },
  { id: 'video', label: 'Video Script', icon: '🎬' },
  { id: 'social', label: 'Social', icon: '📱' },
];

const LANGUAGES: { code: Language; name: string; native: string }[] = [
  { code: 'en', name: 'English', native: 'English' },
  { code: 'hi', name: 'Hindi', native: 'हिन्दी' },
  { code: 'ta', name: 'Tamil', native: 'தமிழ்' },
  { code: 'te', name: 'Telugu', native: 'తెలుగు' },
  { code: 'kn', name: 'Kannada', native: 'ಕನ್ನಡ' },
  { code: 'ml', name: 'Malayalam', native: 'മലയാളം' },
  { code: 'bn', name: 'Bengali', native: 'বাংলা' },
  { code: 'mr', name: 'Marathi', native: 'मराठी' },
  { code: 'gu', name: 'Gujarati', native: 'ગુજરાતી' },
];

const FESTIVALS: FestivalConfig[] = [
  { id: 'diwali', name: 'Diwali', emoji: '🪔', colors: ['#FFD700', '#FF6B00', '#8B0000'], keywords: ['lights', 'prosperity', 'celebration'] },
  { id: 'holi', name: 'Holi', emoji: '🎨', colors: ['#FF1493', '#00FF00', '#FFD700'], keywords: ['colors', 'joy', 'spring'] },
  { id: 'eid', name: 'Eid', emoji: '🌙', colors: ['#228B22', '#FFD700', '#FFFFFF'], keywords: ['blessings', 'togetherness', 'feast'] },
  { id: 'onam', name: 'Onam', emoji: '🌸', colors: ['#FFD700', '#FF6B00', '#008000'], keywords: ['harvest', 'tradition', 'Kerala'] },
  { id: 'pongal', name: 'Pongal', emoji: '🍚', colors: ['#FF6B00', '#FFD700', '#8B4513'], keywords: ['harvest', 'gratitude', 'Tamil Nadu'] },
  { id: 'durga-puja', name: 'Durga Puja', emoji: '🙏', colors: ['#FF0000', '#FFD700', '#FFFFFF'], keywords: ['power', 'victory', 'Bengal'] },
  { id: 'christmas', name: 'Christmas', emoji: '🎄', colors: ['#228B22', '#FF0000', '#FFFFFF'], keywords: ['joy', 'gifts', 'celebration'] },
  { id: 'navratri', name: 'Navratri', emoji: '💃', colors: ['#FF1493', '#FFD700', '#9400D3'], keywords: ['dance', 'devotion', 'energy'] },
];

// ============================================================================
// MOCK DATA (fallback)
// ============================================================================

const MOCK_VARIANTS: Variant[] = [
  {
    id: 'variant-a',
    label: 'Variant A',
    score: 87,
    copy: {
      headline: 'Unlock Natural Energy That Lasts All Day',
      body: 'Experience the power of clinically-tested Ashwagandha extract. Join 10 lakh+ Indians who trust our natural immunity support for daily wellness. No artificial colors, no preservatives - just pure natural goodness.',
      cta: 'Start Your Wellness Journey →',
    },
    imagePrompt: 'Indian family in modern kitchen, golden morning light streaming through windows, grandmother showing traditional brass cup to young professional granddaughter, warm amber tones, lifestyle photography, authentic Indian setting, premium health supplement bottle on marble counter',
    videoScript: `[SCENE 1 - 0:00-0:03]
Visual: Close-up of hands holding traditional brass cup with warm milk
Audio: Soft instrumental music begins
Text overlay: "Some secrets are timeless"

[SCENE 2 - 0:03-0:08]
Visual: Wide shot of modern Indian kitchen, grandmother with granddaughter
Audio: Grandmother's voice: "Your great-grandmother knew this..."
Text overlay: "50 years of family wisdom"

[SCENE 3 - 0:08-0:15]
Visual: Split screen - traditional preparation vs modern supplement
Audio: "Now backed by 12 clinical studies"
Text overlay: "Ancient wisdom meets modern science"

[SCENE 4 - 0:15-0:20]
Visual: Young professional woman energetically starting her day
Audio: Music crescendo
Text overlay: "Natural energy that lasts"

[SCENE 5 - 0:20-0:25]
Visual: Product shot with family in background
Audio: "Ashwagandha Plus - for the whole family"
CTA: "Order now - use code FAMILY20"`,
    socialCaptions: {
      instagram: '✨ Your grandmother knew this secret 50 years ago. Now it\'s backed by science. \n\nJoin 10 lakh+ Indians who\'ve discovered the natural way to boost immunity & energy 🌿\n\n#Ashwagandha #NaturalWellness #IndianHeritage #ImmunityBoost #AyurvedaModern #HealthyLiving #WellnessJourney',
      facebook: 'What if your grandmother\'s health secret was backed by 12 clinical studies? 🔬\n\nOur Ashwagandha Plus combines traditional wisdom with modern science. Clinically tested. Naturally powerful.\n\n✅ 10 lakh+ happy Indians\n✅ No artificial additives\n✅ Family-safe formula\n\nStart your wellness journey today! Link in bio.',
      twitter: 'Your grandmother\'s immunity secret + modern science = Ashwagandha Plus 🌿\n\n12 clinical studies. 10L+ Indians trust us.\n\nNo artificial anything. Just natural goodness.\n\n#Wellness #Ayurveda',
    },
  },
  {
    id: 'variant-b',
    label: 'Variant B',
    score: 82,
    copy: {
      headline: 'Finally, Ayurveda You Can Trust - Backed by Science',
      body: 'Skeptical about supplements? So were we. That\'s why we put Ashwagandha through 12 rigorous clinical trials with 3000+ participants. The results? Published in peer-reviewed journals. Real science, real results.',
      cta: 'See the Research →',
    },
    imagePrompt: 'Clean white laboratory setting with Ashwagandha plant specimen, modern scientific equipment, molecular structure visualization floating in background, professional Indian scientist examining data on tablet, premium minimal aesthetic, soft clinical lighting',
    videoScript: `[SCENE 1 - 0:00-0:05]
Visual: Text on white background
Audio: Professional narrator
Text overlay: "12 clinical studies. 3000+ participants. 1 conclusion."

[SCENE 2 - 0:05-0:12]
Visual: Lab footage, data visualizations
Audio: "When we set out to prove Ayurveda works..."
Text overlay: "Peer-reviewed. Published. Proven."

[SCENE 3 - 0:12-0:20]
Visual: Before/after cortisol level infographic
Audio: "27% reduction in cortisol levels"
Text overlay: "Measurable results"

[SCENE 4 - 0:20-0:25]
Visual: Product with research papers
Audio: "Science meets tradition"
CTA: "Download the full study"`,
    socialCaptions: {
      instagram: '🔬 We don\'t just say it works. We proved it.\n\n12 clinical studies\n3000+ participants\nPeer-reviewed publication\n\nThis isn\'t your typical supplement. This is Ayurveda that stands up to scrutiny. 📊\n\n#EvidenceBasedAyurveda #ClinicallyProven #ScienceMeetsNature #ResearchBacked',
      facebook: 'Tired of supplements with big claims and zero proof? 🤔\n\nWe get it. That\'s why we invested in REAL research:\n📊 12 clinical trials\n👥 3000+ participants\n📰 Published in International Journal of Ayurveda Research\n\nScan the QR code for the full study. No marketing fluff - just data.',
      twitter: '"Show me the research" - You\n"Here\'s 12 clinical studies" - Us\n\nAyurveda that passes peer review. Link in bio for the full data. 📊\n\n#ResearchBacked',
    },
  },
  {
    id: 'variant-c',
    label: 'Variant C',
    score: 79,
    copy: {
      headline: 'The 3 PM Slump is Officially Cancelled',
      body: 'That afternoon crash? Those 4th cups of coffee? What if there was a better way? Natural adaptogens that work WITH your body, not against it. No jitters. No crash. Just steady energy from morning to evening.',
      cta: 'Cancel Your Afternoon Crash →',
    },
    imagePrompt: 'Young Indian professional woman in modern co-working space, confident smile, afternoon sunlight, laptop and coffee cup nearby, energetic pose, contemporary Indian office fashion, warm professional atmosphere, productivity and wellness vibe',
    videoScript: `[SCENE 1 - 0:00-0:03]
Visual: Clock showing 3:00 PM
Audio: Dramatic music sting
Text overlay: "3 PM."

[SCENE 2 - 0:03-0:08]
Visual: Office worker yawning, reaching for 4th coffee
Audio: "We've all been there..."
Text overlay: "The afternoon slump is real"

[SCENE 3 - 0:08-0:15]
Visual: Same person, different day, energetic at 3 PM
Audio: "What if you didn't have to fight it?"
Text overlay: "Adaptogens that actually work"

[SCENE 4 - 0:15-0:22]
Visual: Split screen - coffee crash vs steady energy graph
Audio: "No spike. No crash. Just steady."
Text overlay: "Natural sustained energy"

[SCENE 5 - 0:22-0:25]
Visual: Product with office setting
Audio: "Ashwagandha Plus - your afternoon ally"
CTA: "Try it free for 14 days"`,
    socialCaptions: {
      instagram: '☕ Cup number 4 at 3 PM? There\'s a better way.\n\nNatural adaptogens that work WITH your body:\n✓ No jitters\n✓ No crash\n✓ Sustained energy\n\nSwipe to see the difference 📊\n\n#AfternoonSlump #NaturalEnergy #WorkplaceWellness #Adaptogens #CoffeeAlternative',
      facebook: 'Your 3 PM coffee is lying to you ☕\n\nIt gives you a spike... then a crash... then another coffee... then poor sleep... then morning fatigue... then more coffee...\n\nBreak the cycle with natural adaptogens that provide STEADY energy. No highs, no lows - just consistent productivity.\n\n14-day free trial. See the difference yourself.',
      twitter: '3 PM: The moment your morning motivation officially dies.\n\nUnless... 👀\n\nNatural adaptogens > caffeine cycle\n\n#WorkplaceWellness',
    },
  },
];

// ============================================================================
// DATA FETCHING HOOK
// ============================================================================

interface CreativePageData {
  variants: Variant[];
  isLoading: boolean;
  isUsingMockData: boolean;
}

function transformApiAsset(asset: CreativeAssetRecord, index: number): Variant {
  const label = asset.label || `Variant ${String.fromCharCode(65 + index)}`;
  const score = asset.score ?? 75;

  // Handle copy which might be nested or at top level
  const copy = asset.copy || {};
  const headline = copy.headline || asset.headline || '';
  const body = copy.body || copy.bodyCopy || asset.bodyCopy || '';
  const cta = copy.cta || asset.cta || '';

  // Handle imagePrompt which might be string or object
  let imagePrompt = '';
  if (typeof asset.imagePrompt === 'string') {
    imagePrompt = asset.imagePrompt;
  } else if (asset.imagePrompt && typeof asset.imagePrompt === 'object') {
    imagePrompt = asset.imagePrompt.prompt || JSON.stringify(asset.imagePrompt);
  }

  // Handle videoScript which might be string or object
  let videoScript = '';
  if (typeof asset.videoScript === 'string') {
    videoScript = asset.videoScript;
  } else if (asset.videoScript && typeof asset.videoScript === 'object') {
    videoScript = JSON.stringify(asset.videoScript, null, 2);
  }

  // Handle social captions
  const socialCaptions = asset.socialCaptions || {};

  return {
    id: asset.id || `variant-${index}`,
    label,
    score,
    copy: { headline, body, cta },
    imagePrompt,
    videoScript,
    socialCaptions: {
      instagram: socialCaptions.instagram || '',
      facebook: socialCaptions.facebook || '',
      twitter: socialCaptions.twitter || socialCaptions.x || '',
    },
  };
}

function useCreativeData(): CreativePageData {
  const [data, setData] = useState<CreativePageData>({
    variants: MOCK_VARIANTS,
    isLoading: true,
    isUsingMockData: true,
  });

  useEffect(() => {
    async function fetchData() {
      try {
        const response = await getCreativeAssets();

        if (response.success && response.data) {
          // API might return array or object with assets/variants/items/creativeSets
          let assets: CreativeAssetRecord[] = [];

          if (Array.isArray(response.data)) {
            assets = response.data;
          } else {
            assets =
              response.data.assets ||
              response.data.variants ||
              response.data.items ||
              response.data.creativeSets ||
              [];
          }

          if (assets.length > 0) {
            const variants = assets.map(transformApiAsset);
            setData({
              variants,
              isLoading: false,
              isUsingMockData: false,
            });
            return;
          }
        }

        // API call failed or returned empty - use mock data
        setData((prev) => ({ ...prev, isLoading: false, isUsingMockData: true }));
      } catch {
        // Network error - fall back to mock data
        console.warn('Creative API unavailable, using mock data');
        setData((prev) => ({ ...prev, isLoading: false, isUsingMockData: true }));
      }
    }

    fetchData();
  }, []);

  return data;
}

// ============================================================================
// COMPONENTS
// ============================================================================

function TabNavigation({
  activeTab,
  onTabChange,
}: {
  activeTab: TabId;
  onTabChange: (tab: TabId) => void;
}) {
  return (
    <div className="flex gap-1 bg-[color:var(--color-surface-0)] p-1 rounded-lg">
      {TABS.map((tab) => (
        <button
          key={tab.id}
          onClick={() => onTabChange(tab.id)}
          className={`flex items-center gap-2 px-4 py-2 rounded-md text-sm font-medium transition-all ${
            activeTab === tab.id
              ? 'bg-[color:var(--color-accent)] text-[color:var(--color-text-primary)]'
              : 'text-[color:var(--color-text-muted)] hover:text-[color:var(--color-text-primary)] hover:bg-[color:var(--color-surface-1)]'
          }`}
        >
          <span>{tab.icon}</span>
          <span>{tab.label}</span>
        </button>
      ))}
    </div>
  );
}

function LanguageToggle({
  selectedLanguage,
  onLanguageChange,
}: {
  selectedLanguage: Language;
  onLanguageChange: (lang: Language) => void;
}) {
  return (
    <div className="flex items-center gap-3">
      <span className="text-sm text-[color:var(--color-text-muted)]">Language:</span>
      <select
        value={selectedLanguage}
        onChange={(e) => onLanguageChange(e.target.value as Language)}
        className="bg-[color:var(--color-surface-0)] border border-[color:var(--color-border)] rounded-lg px-3 py-2 text-sm text-[color:var(--color-text-primary)] focus:border-[color:var(--color-accent)] focus:outline-none"
      >
        {LANGUAGES.map((lang) => (
          <option key={lang.code} value={lang.code}>
            {lang.native} ({lang.name})
          </option>
        ))}
      </select>
    </div>
  );
}

function FestivalAdapter({
  selectedFestival,
  onFestivalChange,
  onAdapt,
}: {
  selectedFestival: string | null;
  onFestivalChange: (festival: string | null) => void;
  onAdapt: () => void;
}) {
  return (
    <div className="bg-[color:var(--color-surface-0)] rounded-xl border border-[color:var(--color-border)] p-4">
      <h3 className="font-semibold text-[color:var(--color-text-primary)] mb-3 flex items-center gap-2">
        <span>🎉</span>
        Festival Adapter
      </h3>
      <div className="flex flex-wrap gap-2 mb-4">
        {FESTIVALS.map((festival) => (
          <button
            key={festival.id}
            onClick={() =>
              onFestivalChange(selectedFestival === festival.id ? null : festival.id)
            }
            className={`px-3 py-1.5 rounded-full text-sm transition-all ${
              selectedFestival === festival.id
                ? 'bg-[color:var(--color-accent)] text-[color:var(--color-text-primary)]'
                : 'bg-[color:var(--color-surface-1)] text-[color:var(--color-text-muted)] hover:bg-[color:var(--color-surface-2)] hover:text-[color:var(--color-text-primary)]'
            }`}
          >
            <span className="mr-1">{festival.emoji}</span>
            {festival.name}
          </button>
        ))}
      </div>
      {selectedFestival && (
        <div className="flex items-center justify-between">
          <div className="flex gap-2">
            {FESTIVALS.find((f) => f.id === selectedFestival)?.colors.map((color, i) => (
              <div
                key={i}
                className="w-6 h-6 rounded-full border border-[color:var(--color-border-strong)]"
                style={{ backgroundColor: color }}
              />
            ))}
          </div>
          <button
            onClick={onAdapt}
            className="px-4 py-2 bg-gradient-to-r from-amber-600 to-orange-500 text-[color:var(--color-text-primary)] rounded-lg text-sm font-medium hover:opacity-90 transition-opacity"
          >
            Adapt Creative
          </button>
        </div>
      )}
    </div>
  );
}

function VariantCard({
  variant,
  activeTab,
  isSelected,
  onSelect,
}: {
  variant: Variant;
  activeTab: TabId;
  isSelected: boolean;
  onSelect: () => void;
}) {
  const getScoreColor = (score: number) => {
    if (score >= 85) return 'text-emerald-400 bg-emerald-500/20';
    if (score >= 70) return 'text-[color:var(--color-accent)] bg-[color:var(--color-accent)]/20';
    return 'text-[color:var(--color-error)] bg-[color:var(--color-error)]/20';
  };

  return (
    <div
      onClick={onSelect}
      className={`bg-[color:var(--color-surface-0)] rounded-xl border cursor-pointer transition-all ${
        isSelected
          ? 'border-[color:var(--color-accent)] ring-2 ring-[color:var(--color-accent)]/20'
          : 'border-[color:var(--color-border)] hover:border-[color:var(--color-border-strong)]'
      }`}
    >
      {/* Header */}
      <div className="flex items-center justify-between p-4 border-b border-[color:var(--color-border)]">
        <div className="flex items-center gap-3">
          <span className="text-lg font-bold text-[color:var(--color-text-primary)]">{variant.label}</span>
          <span
            className={`px-2 py-0.5 rounded text-xs font-bold ${getScoreColor(variant.score)}`}
          >
            {variant.score}
          </span>
        </div>
        <div className="flex gap-2">
          <button className="p-2 text-[color:var(--color-text-muted)] hover:text-[color:var(--color-text-primary)] hover:bg-[color:var(--color-surface-1)] rounded-lg transition-colors">
            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 16H6a2 2 0 01-2-2V6a2 2 0 012-2h8a2 2 0 012 2v2m-6 12h8a2 2 0 002-2v-8a2 2 0 00-2-2h-8a2 2 0 00-2 2v8a2 2 0 002 2z" />
            </svg>
          </button>
          <button className="p-2 text-[color:var(--color-text-muted)] hover:text-[color:var(--color-text-primary)] hover:bg-[color:var(--color-surface-1)] rounded-lg transition-colors">
            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" />
            </svg>
          </button>
        </div>
      </div>

      {/* Content based on active tab */}
      <div className="p-4">
        {activeTab === 'copy' && (
          <div className="space-y-4">
            <div>
              <label className="text-xs text-[color:var(--color-text-muted)] uppercase tracking-wide">Headline</label>
              <p className="text-[color:var(--color-text-primary)] font-semibold mt-1">{variant.copy.headline}</p>
            </div>
            <div>
              <label className="text-xs text-[color:var(--color-text-muted)] uppercase tracking-wide">Body Copy</label>
              <p className="text-[color:var(--color-text-secondary)] text-sm mt-1 leading-relaxed">{variant.copy.body}</p>
            </div>
            <div>
              <label className="text-xs text-[color:var(--color-text-muted)] uppercase tracking-wide">CTA</label>
              <p className="text-[color:var(--color-accent)] font-medium mt-1">{variant.copy.cta}</p>
            </div>
          </div>
        )}

        {activeTab === 'image' && (
          <div>
            <label className="text-xs text-[color:var(--color-text-muted)] uppercase tracking-wide">Image Generation Prompt</label>
            <div className="mt-2 p-3 bg-[color:var(--color-surface-1)] rounded-lg">
              <p className="text-[color:var(--color-text-secondary)] text-sm leading-relaxed font-mono">{variant.imagePrompt}</p>
            </div>
            <div className="mt-3 flex gap-2">
              <button className="px-3 py-1.5 bg-[color:var(--color-accent)] text-[color:var(--color-text-primary)] text-xs rounded-lg hover:bg-[color:var(--color-accent-hover)] transition-colors">
                Generate with DALL-E
              </button>
              <button className="px-3 py-1.5 bg-[color:var(--color-surface-2)] text-[color:var(--color-text-primary)] text-xs rounded-lg hover:bg-[color:var(--color-surface-hover)] transition-colors">
                Generate with Midjourney
              </button>
            </div>
          </div>
        )}

        {activeTab === 'video' && (
          <div>
            <label className="text-xs text-[color:var(--color-text-muted)] uppercase tracking-wide">Video Script (25s)</label>
            <div className="mt-2 p-3 bg-[color:var(--color-surface-1)] rounded-lg max-h-64 overflow-y-auto">
              <pre className="text-[color:var(--color-text-secondary)] text-xs leading-relaxed whitespace-pre-wrap font-mono">
                {variant.videoScript}
              </pre>
            </div>
            <div className="mt-3 flex gap-2">
              <button className="px-3 py-1.5 bg-[color:var(--color-accent)] text-[color:var(--color-text-primary)] text-xs rounded-lg hover:bg-[color:var(--color-accent-hover)] transition-colors">
                Export to Storyboard
              </button>
              <button className="px-3 py-1.5 bg-[color:var(--color-surface-2)] text-[color:var(--color-text-primary)] text-xs rounded-lg hover:bg-[color:var(--color-surface-hover)] transition-colors">
                Generate with Runway
              </button>
            </div>
          </div>
        )}

        {activeTab === 'social' && (
          <div className="space-y-4">
            <div>
              <div className="flex items-center gap-2 mb-2">
                <span className="text-pink-500">📸</span>
                <label className="text-xs text-[color:var(--color-text-muted)] uppercase tracking-wide">Instagram</label>
              </div>
              <p className="text-[color:var(--color-text-secondary)] text-sm leading-relaxed bg-[color:var(--color-surface-1)] p-3 rounded-lg">
                {variant.socialCaptions.instagram}
              </p>
            </div>
            <div>
              <div className="flex items-center gap-2 mb-2">
                <span className="text-blue-500">📘</span>
                <label className="text-xs text-[color:var(--color-text-muted)] uppercase tracking-wide">Facebook</label>
              </div>
              <p className="text-[color:var(--color-text-secondary)] text-sm leading-relaxed bg-[color:var(--color-surface-1)] p-3 rounded-lg">
                {variant.socialCaptions.facebook}
              </p>
            </div>
            <div>
              <div className="flex items-center gap-2 mb-2">
                <span className="text-sky-400">🐦</span>
                <label className="text-xs text-[color:var(--color-text-muted)] uppercase tracking-wide">Twitter/X</label>
              </div>
              <p className="text-[color:var(--color-text-secondary)] text-sm leading-relaxed bg-[color:var(--color-surface-1)] p-3 rounded-lg">
                {variant.socialCaptions.twitter}
              </p>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

function ComparisonView({
  variants,
  selectedIds,
}: {
  variants: Variant[];
  selectedIds: string[];
}) {
  const selectedVariants = variants.filter((v) => selectedIds.includes(v.id));

  if (selectedVariants.length < 2) {
    return (
      <div className="bg-[color:var(--color-surface-0)] rounded-xl border border-[color:var(--color-border)] p-8 text-center">
        <p className="text-[color:var(--color-text-muted)]">Select 2 or more variants to compare</p>
      </div>
    );
  }

  return (
    <div className="bg-[color:var(--color-surface-0)] rounded-xl border border-[color:var(--color-border)] overflow-hidden">
      <div className="p-4 border-b border-[color:var(--color-border)]">
        <h3 className="font-semibold text-[color:var(--color-text-primary)]">Side-by-Side Comparison</h3>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-[color:var(--color-border)]">
              <th className="p-3 text-left text-[color:var(--color-text-muted)] font-medium">Metric</th>
              {selectedVariants.map((v) => (
                <th key={v.id} className="p-3 text-left text-[color:var(--color-text-primary)] font-semibold">
                  {v.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            <tr className="border-b border-[color:var(--color-border-subtle)]">
              <td className="p-3 text-[color:var(--color-text-muted)]">Composite Score</td>
              {selectedVariants.map((v) => (
                <td key={v.id} className="p-3">
                  <span className={`px-2 py-0.5 rounded text-xs font-bold ${
                    v.score >= 85 ? 'text-emerald-400 bg-emerald-500/20' :
                    v.score >= 70 ? 'text-[color:var(--color-accent)] bg-[color:var(--color-accent)]/20' :
                    'text-[color:var(--color-error)] bg-[color:var(--color-error)]/20'
                  }`}>
                    {v.score}
                  </span>
                </td>
              ))}
            </tr>
            <tr className="border-b border-[color:var(--color-border-subtle)]">
              <td className="p-3 text-[color:var(--color-text-muted)]">Headline Length</td>
              {selectedVariants.map((v) => (
                <td key={v.id} className="p-3 text-[color:var(--color-text-secondary)]">
                  {v.copy.headline.length} chars
                </td>
              ))}
            </tr>
            <tr className="border-b border-[color:var(--color-border-subtle)]">
              <td className="p-3 text-[color:var(--color-text-muted)]">Body Length</td>
              {selectedVariants.map((v) => (
                <td key={v.id} className="p-3 text-[color:var(--color-text-secondary)]">
                  {v.copy.body.length} chars
                </td>
              ))}
            </tr>
            <tr>
              <td className="p-3 text-[color:var(--color-text-muted)]">Tone</td>
              {selectedVariants.map((v, i) => (
                <td key={v.id} className="p-3 text-[color:var(--color-text-secondary)]">
                  {i === 0 ? 'Warm & Traditional' : i === 1 ? 'Scientific & Professional' : 'Relatable & Humorous'}
                </td>
              ))}
            </tr>
          </tbody>
        </table>
      </div>
    </div>
  );
}

function GenerationControls({
  generating,
  onGenerate,
}: {
  generating: boolean;
  onGenerate: () => void;
}) {
  return (
    <div className="bg-[color:var(--color-surface-0)] rounded-xl border border-[color:var(--color-border)] p-4">
      <h3 className="font-semibold text-[color:var(--color-text-primary)] mb-4 flex items-center gap-2">
        <span>⚡</span>
        Quick Actions
      </h3>
      <div className="grid grid-cols-2 gap-3">
        <button
          onClick={onGenerate}
          disabled={generating}
          className="flex items-center justify-center gap-2 px-4 py-3 bg-gradient-to-r from-amber-600 to-orange-500 text-[color:var(--color-text-primary)] rounded-lg font-medium hover:opacity-90 transition-opacity disabled:opacity-50"
        >
          {generating ? (
            <>
              <svg className="animate-spin h-4 w-4" viewBox="0 0 24 24">
                <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" fill="none" />
                <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
              </svg>
              Generating...
            </>
          ) : (
            <>
              <span>🎯</span>
              Generate Creative
            </>
          )}
        </button>
        <button className="flex items-center justify-center gap-2 px-4 py-3 bg-[color:var(--color-surface-1)] text-[color:var(--color-text-primary)] rounded-lg font-medium hover:bg-[color:var(--color-surface-2)] transition-colors">
          <span>📊</span>
          A/B Test
        </button>
        <button className="flex items-center justify-center gap-2 px-4 py-3 bg-[color:var(--color-surface-1)] text-[color:var(--color-text-primary)] rounded-lg font-medium hover:bg-[color:var(--color-surface-2)] transition-colors">
          <span>💾</span>
          Save Set
        </button>
        <button className="flex items-center justify-center gap-2 px-4 py-3 bg-[color:var(--color-surface-1)] text-[color:var(--color-text-primary)] rounded-lg font-medium hover:bg-[color:var(--color-surface-2)] transition-colors">
          <span>📤</span>
          Export All
        </button>
      </div>
    </div>
  );
}

// ============================================================================
// MAIN PAGE
// ============================================================================

export default function CreativeStudioPage() {
  const { variants, isLoading, isUsingMockData } = useCreativeData();

  const [activeTab, setActiveTab] = useState<TabId>('copy');
  const [selectedLanguage, setSelectedLanguage] = useState<Language>('en');
  const [selectedFestival, setSelectedFestival] = useState<string | null>(null);
  const [selectedVariantIds, setSelectedVariantIds] = useState<string[]>([]);
  const [showComparison, setShowComparison] = useState(false);
  const [generating, setGenerating] = useState(false);

  // Set initial selected variant when data loads
  useEffect(() => {
    if (variants.length > 0 && selectedVariantIds.length === 0) {
      setSelectedVariantIds([variants[0].id]);
    }
  }, [variants, selectedVariantIds.length]);

  const handleVariantSelect = (variantId: string) => {
    setSelectedVariantIds((prev) => {
      if (prev.includes(variantId)) {
        return prev.filter((id) => id !== variantId);
      }
      return [...prev, variantId];
    });
  };

  const handleFestivalAdapt = () => {
    const festival = FESTIVALS.find((f) => f.id === selectedFestival);
    if (festival) {
      alert(`Adapting creative for ${festival.name}... This would trigger the API to regenerate variants with festival-specific themes, colors, and keywords.`);
    }
  };

  const handleGenerate = async () => {
    setGenerating(true);
    try {
      const response = await generateCreativeAssets({});
      if (response.success) {
        // Refresh page to get new assets
        window.location.reload();
      } else {
        console.error('Failed to generate creative assets:', response.error);
        alert(`Generation failed: ${response.error || 'Unknown error'}`);
      }
    } catch (error) {
      console.error('Error generating creative assets:', error);
      alert('Failed to generate creative assets. Please try again.');
    } finally {
      setGenerating(false);
    }
  };

  if (isLoading) {
    return (
      <div className="min-h-screen bg-[color:var(--color-surface-0)] p-6 flex items-center justify-center">
        <div className="text-center">
          <div className="animate-spin w-8 h-8 border-2 border-amber-500 border-t-transparent rounded-full mx-auto mb-4" />
          <p className="text-[color:var(--color-text-secondary)]">Loading creative assets...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[color:var(--color-surface-0)] p-6">
      {/* Header */}
      <div className="flex flex-col lg:flex-row items-start lg:items-center justify-between gap-4 mb-6">
        <div>
          <h1 className="text-2xl font-bold bg-gradient-to-r from-amber-400 to-orange-400 bg-clip-text text-transparent">
            Creative Studio
          </h1>
          <p className="text-sm text-[color:var(--color-text-muted)] mt-1 flex items-center gap-2">
            Generate and compare A/B variants
            {isUsingMockData && (
              <span className="px-2 py-0.5 text-xs bg-amber-500/20 text-amber-400 rounded">
                Demo Mode
              </span>
            )}
          </p>
        </div>
        <div className="flex items-center gap-4">
          <LanguageToggle
            selectedLanguage={selectedLanguage}
            onLanguageChange={setSelectedLanguage}
          />
          <button
            onClick={() => setShowComparison(!showComparison)}
            className={`px-4 py-2 rounded-lg text-sm font-medium transition-all ${
              showComparison
                ? 'bg-[color:var(--color-accent)] text-[color:var(--color-text-primary)]'
                : 'bg-[color:var(--color-surface-1)] text-[color:var(--color-text-muted)] hover:text-[color:var(--color-text-primary)]'
            }`}
          >
            {showComparison ? '📊 Hide Comparison' : '📊 Compare'}
          </button>
        </div>
      </div>

      {/* Tab Navigation */}
      <div className="mb-6">
        <TabNavigation activeTab={activeTab} onTabChange={setActiveTab} />
      </div>

      {/* Main Content Grid */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        {/* Left: Variants (70%) */}
        <div className="xl:col-span-8 space-y-4">
          {/* Comparison View */}
          {showComparison && (
            <ComparisonView variants={variants} selectedIds={selectedVariantIds} />
          )}

          {/* Variant Cards */}
          <div className="grid grid-cols-1 lg:grid-cols-2 xl:grid-cols-1 2xl:grid-cols-2 gap-4">
            {variants.map((variant) => (
              <VariantCard
                key={variant.id}
                variant={variant}
                activeTab={activeTab}
                isSelected={selectedVariantIds.includes(variant.id)}
                onSelect={() => handleVariantSelect(variant.id)}
              />
            ))}
          </div>
        </div>

        {/* Right: Controls (30%) */}
        <div className="xl:col-span-4 space-y-4">
          {/* Festival Adapter */}
          <FestivalAdapter
            selectedFestival={selectedFestival}
            onFestivalChange={setSelectedFestival}
            onAdapt={handleFestivalAdapt}
          />

          {/* Generation Controls */}
          <GenerationControls generating={generating} onGenerate={handleGenerate} />

          {/* Brand Voice Summary */}
          <div className="bg-[color:var(--color-surface-0)] rounded-xl border border-[color:var(--color-border)] p-4">
            <h3 className="font-semibold text-[color:var(--color-text-primary)] mb-3 flex items-center gap-2">
              <span>🎨</span>
              Active Brand Voice
            </h3>
            <div className="space-y-3 text-sm">
              <div className="flex justify-between">
                <span className="text-[color:var(--color-text-muted)]">Brand</span>
                <span className="text-[color:var(--color-text-primary)]">Ashwagandha Plus</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[color:var(--color-text-muted)]">Category</span>
                <span className="text-[color:var(--color-text-primary)]">Health Supplements</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[color:var(--color-text-muted)]">Tone</span>
                <span className="text-[color:var(--color-accent)]">Warm, Trustworthy, Scientific</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[color:var(--color-text-muted)]">Target</span>
                <span className="text-[color:var(--color-text-primary)]">Urban Health-Conscious 25-45</span>
              </div>
            </div>
          </div>

          {/* Performance Predictions */}
          <div className="bg-[color:var(--color-surface-0)] rounded-xl border border-[color:var(--color-border)] p-4">
            <h3 className="font-semibold text-[color:var(--color-text-primary)] mb-3 flex items-center gap-2">
              <span>📈</span>
              Performance Predictions
            </h3>
            <div className="space-y-3">
              <div>
                <div className="flex justify-between text-sm mb-1">
                  <span className="text-[color:var(--color-text-muted)]">Engagement Rate</span>
                  <span className="text-emerald-400">+24%</span>
                </div>
                <div className="h-2 bg-[color:var(--color-surface-1)] rounded-full overflow-hidden">
                  <div className="h-full w-3/4 bg-gradient-to-r from-emerald-500 to-emerald-400 rounded-full" />
                </div>
              </div>
              <div>
                <div className="flex justify-between text-sm mb-1">
                  <span className="text-[color:var(--color-text-muted)]">Click-Through</span>
                  <span className="text-[color:var(--color-accent)]">+18%</span>
                </div>
                <div className="h-2 bg-[color:var(--color-surface-1)] rounded-full overflow-hidden">
                  <div className="h-full w-2/3 bg-gradient-to-r from-amber-500 to-amber-400 rounded-full" />
                </div>
              </div>
              <div>
                <div className="flex justify-between text-sm mb-1">
                  <span className="text-[color:var(--color-text-muted)]">Brand Recall</span>
                  <span className="text-[color:var(--color-accent)]">+31%</span>
                </div>
                <div className="h-2 bg-[color:var(--color-surface-1)] rounded-full overflow-hidden">
                  <div className="h-full w-4/5 bg-gradient-to-r from-amber-500 to-amber-400 rounded-full" />
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
