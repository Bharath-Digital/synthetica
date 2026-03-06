'use client';

import { useState } from 'react';
import {
  TAFPMatrix,
  BriefCard,
  DecisionInsights,
  BehavioralPortfolio,
} from './components';
import type { TAFPCell, ThemeLift, Segment, PortfolioStats } from './components';

// ============================================================================
// CONSTANTS
// ============================================================================

const RECOMMENDATIONS = {
  PRODUCE: 'produce',
  REVISE: 'revise',
  KILL: 'kill',
} as const;

// ============================================================================
// MOCK DATA - Indian Health Supplements Category
// ============================================================================

const MOCK_SESSIONS = [
  { id: 'sess-001', name: 'Ashwagandha Launch Q1', category: 'Health Supplements', geo: 'Pan-India', status: 'active' as const },
  { id: 'sess-002', name: 'Protein Powder Rebrand', category: 'Sports Nutrition', geo: 'Metro Cities', status: 'completed' as const },
  { id: 'sess-003', name: 'Chyawanprash Winter Push', category: 'Ayurvedic', geo: 'North India', status: 'draft' as const },
];

const MOCK_TAFP_CELLS: TAFPCell[] = [
  // Theme: Natural Immunity
  {
    id: 'tafp-001',
    theme: 'Natural Immunity',
    angle: 'Ancient Wisdom for Modern Immunity',
    format: 'video',
    persona: { name: 'Health-Conscious Priya', avatar: '👩🏽', segment: 'Urban Professional' },
    compositeScore: 87,
    confidence: 92,
    recommendation: 'produce',
    hook: 'Your grandmother knew this secret 50 years ago',
    keyMessages: [
      'Clinically tested Ashwagandha extract with 5% withanolides',
      'Used by 10 lakh+ Indians for daily immunity support',
      'No artificial colors or preservatives - pure natural goodness',
    ],
    dos: ['Use family imagery showing multi-generational trust', 'Include clinical study references', 'Show morning routine integration'],
    donts: ['Avoid medical claims without disclaimers', 'Don\'t show unrealistic body transformations', 'No comparison with prescription medication'],
    languageTips: ['Gharelu nuskha', 'Immunity booster nahi, immunity supporter bolo', 'Natural aur chemical-free'],
    tone: 'Warm, trustworthy, science-backed traditional',
    visualDirection: 'Golden hour lighting, Indian kitchen setting, grandmother-grandchild moment',
  },
  {
    id: 'tafp-002',
    theme: 'Natural Immunity',
    angle: 'Daily Defense System',
    format: 'carousel',
    persona: { name: 'Busy Mom Kavita', avatar: '👩🏽‍🦱', segment: 'Family Caretaker' },
    compositeScore: 79,
    confidence: 85,
    recommendation: 'produce',
    hook: 'One spoon in the morning, zero sick leaves this season',
    keyMessages: [
      'Easy morning routine - just mix with warm water or milk',
      'Safe for the whole family including kids 5+',
      'Visible energy difference in just 14 days',
    ],
    dos: ['Show real family testimonials', 'Include ease of preparation', 'Morning routine visual'],
    donts: ['Don\'t promise cure for diseases', 'Avoid complex ingredient lists upfront'],
    languageTips: ['Subah ki aadat', 'Poori family ke liye safe', 'Simple hai, effective hai'],
    tone: 'Practical, reassuring, family-oriented',
    visualDirection: 'Bright morning kitchen, mom preparing for kids, happy family breakfast',
  },
  {
    id: 'tafp-003',
    theme: 'Natural Immunity',
    angle: 'Science Meets Ayurveda',
    format: 'static',
    persona: { name: 'Skeptical Scientist Rahul', avatar: '👨🏽‍🔬', segment: 'Research-Driven' },
    compositeScore: 72,
    confidence: 78,
    recommendation: 'revise',
    hook: 'Finally, Ayurveda with peer-reviewed research',
    keyMessages: [
      '12 clinical studies, 3000+ participants',
      'Standardized extract with measurable bioactive compounds',
      'Published in International Journal of Ayurveda Research',
    ],
    dos: ['Lead with data and numbers', 'Show lab/research imagery', 'Include QR for full study'],
    donts: ['Don\'t oversimplify the science', 'Avoid mystical/spiritual imagery'],
    languageTips: ['Clinically proven', 'Research-backed', 'Evidence-based Ayurveda'],
    tone: 'Professional, data-driven, academic',
    visualDirection: 'Clean white background, infographic style, molecular structure hints',
  },

  // Theme: Energy & Vitality
  {
    id: 'tafp-004',
    theme: 'Energy & Vitality',
    angle: 'From Sluggish to Super',
    format: 'reel',
    persona: { name: 'Gym Bro Arjun', avatar: '💪', segment: 'Fitness Enthusiast' },
    compositeScore: 91,
    confidence: 88,
    recommendation: 'produce',
    hook: '6 AM workouts without the 10 PM crash',
    keyMessages: [
      'Sustained energy release, not caffeine spike and crash',
      'Perfect pre-workout or morning supplement',
      '30-day transformation challenge with visible results',
    ],
    dos: ['Show before/after energy levels', 'Include workout footage', 'Feature real user transformations'],
    donts: ['Don\'t promise muscle gains from supplement alone', 'Avoid steroid-like imagery'],
    languageTips: ['Energy jo tikti hai', 'Crash nahi, consistent energy', 'Workout ka asli partner'],
    tone: 'Energetic, motivational, authentic',
    visualDirection: 'Gym setting, dynamic movement, split-screen energy comparison',
  },
  {
    id: 'tafp-005',
    theme: 'Energy & Vitality',
    angle: 'Beat the Afternoon Slump',
    format: 'video',
    persona: { name: 'Corporate Warrior Neha', avatar: '👩🏽‍💼', segment: 'Working Professional' },
    compositeScore: 84,
    confidence: 90,
    recommendation: 'produce',
    hook: 'The 3 PM meeting slump is officially cancelled',
    keyMessages: [
      'Natural adaptogen support for sustained focus',
      'No jitters, no crash - just steady productivity',
      'Works alongside your coffee, not against it',
    ],
    dos: ['Office setting relatable moments', 'Show productivity improvement', 'Include subtle humor about work life'],
    donts: ['Don\'t mock other energy solutions', 'Avoid making it seem like a stimulant'],
    languageTips: ['Dopahar ki neend bhagao', 'Focus jo poora din chale', 'Chai ke saath, nahi uske badle'],
    tone: 'Professional yet relatable, slightly humorous',
    visualDirection: 'Modern office, before/after productivity, comfortable professional setting',
  },
  {
    id: 'tafp-006',
    theme: 'Energy & Vitality',
    angle: 'Natural Energy for Parents',
    format: 'story',
    persona: { name: 'Tired Dad Vikram', avatar: '👨🏽', segment: 'New Parent' },
    compositeScore: 68,
    confidence: 72,
    recommendation: 'revise',
    hook: 'Running after toddlers requires natural fuel',
    keyMessages: [
      'Energy to keep up with kids without caffeine dependency',
      'Safe for new parents - no weird ingredients',
      'Better sleep quality means more energy during the day',
    ],
    dos: ['Show realistic parenting moments', 'Include sleep benefit angle', 'Feature dad-specific scenarios'],
    donts: ['Don\'t make parenting look too perfect', 'Avoid gender stereotypes in parenting'],
    languageTips: ['Bacchon ki energy se match karo', 'Neend bhi better, din bhi better', 'Papa ki shakti'],
    tone: 'Empathetic, realistic, supportive',
    visualDirection: 'Home setting, playful parenting moments, authentic tired-but-happy dad',
  },

  // Theme: Stress Relief
  {
    id: 'tafp-007',
    theme: 'Stress Relief',
    angle: 'Calm Mind, Clear Thoughts',
    format: 'video',
    persona: { name: 'Anxious Student Aisha', avatar: '👩🏽‍🎓', segment: 'Student' },
    compositeScore: 76,
    confidence: 81,
    recommendation: 'produce',
    hook: 'Exam stress shouldn\'t cost you your health',
    keyMessages: [
      'Clinically shown to reduce cortisol levels by 27%',
      'Better focus and memory retention during study sessions',
      'Natural support without drowsiness or dependency',
    ],
    dos: ['Show relatable study pressure moments', 'Include focus benefits', 'Feature student testimonials'],
    donts: ['Don\'t promise guaranteed exam success', 'Avoid anxiety medication comparisons'],
    languageTips: ['Tension kam, padhai zyada', 'Exams ka stress natural tareeke se handle', 'Focus sharp rakho'],
    tone: 'Understanding, supportive, encouraging',
    visualDirection: 'Study room setting, calm study session, before/after stress visualization',
  },
  {
    id: 'tafp-008',
    theme: 'Stress Relief',
    angle: 'Corporate Burnout Recovery',
    format: 'carousel',
    persona: { name: 'Burnt-out Manager Suresh', avatar: '👨🏽‍💼', segment: 'Senior Professional' },
    compositeScore: 58,
    confidence: 65,
    recommendation: 'kill',
    hook: 'Work-life balance starts from within',
    keyMessages: [
      'Adaptogenic support for high-pressure environments',
      'Reduce stress without reducing productivity',
      'Support for better sleep and recovery',
    ],
    dos: ['Acknowledge corporate pressure realistically', 'Include recovery messaging', 'Show sustainable wellness'],
    donts: ['Don\'t make it seem like a burnout cure', 'Avoid toxic positivity about work culture'],
    languageTips: ['Kaam ka bojh halka karo', 'Stress management naturally', 'Balance banao'],
    tone: 'Empathetic, professional, solutions-oriented',
    visualDirection: 'Office to home transition, peaceful evening routine, stress relief visualization',
  },

  // Theme: Sleep Quality
  {
    id: 'tafp-009',
    theme: 'Sleep Quality',
    angle: 'Deep Sleep, Fresh Mornings',
    format: 'video',
    persona: { name: 'Insomniac IT Pro Deepak', avatar: '👨🏽‍💻', segment: 'Night Shift Worker' },
    compositeScore: 82,
    confidence: 86,
    recommendation: 'produce',
    hook: 'Your screen time shouldn\'t decide your sleep time',
    keyMessages: [
      'Natural sleep support without morning grogginess',
      'Works with your body\'s natural sleep cycle',
      'Safe for daily use with no dependency concerns',
    ],
    dos: ['Acknowledge screen/work late challenges', 'Show improved morning quality', 'Include realistic night routines'],
    donts: ['Don\'t promise instant sleep', 'Avoid sleeping pill comparisons'],
    languageTips: ['Neend natural, subah taazgi', 'Screen ke baad bhi chain ki neend', 'No hangover feeling'],
    tone: 'Calming, understanding, reassuring',
    visualDirection: 'Bedroom setting, blue light transition to warm, peaceful sleep visuals',
  },
  {
    id: 'tafp-010',
    theme: 'Sleep Quality',
    angle: 'Ayurvedic Night Ritual',
    format: 'static',
    persona: { name: 'Traditional Wellness Seeker Meera', avatar: '🧘🏽‍♀️', segment: 'Yoga Enthusiast' },
    compositeScore: 71,
    confidence: 75,
    recommendation: 'revise',
    hook: 'Ancient wisdom for modern sleeplessness',
    keyMessages: [
      'Traditional Ashwagandha preparation method for optimal absorption',
      'Part of complete night-time wellness routine',
      'Combine with warm milk for enhanced benefits',
    ],
    dos: ['Include traditional preparation methods', 'Show evening ritual context', 'Feature wellness routine integration'],
    donts: ['Don\'t make it seem complicated', 'Avoid overly mystical presentation'],
    languageTips: ['Raat ki vidhi', 'Dadi maa ka nuskha', 'Garam doodh ke saath'],
    tone: 'Traditional, peaceful, ritualistic',
    visualDirection: 'Warm evening setting, traditional brass utensils, peaceful bedroom ambiance',
  },

  // Theme: Women's Health
  {
    id: 'tafp-011',
    theme: 'Women\'s Health',
    angle: 'Hormone Harmony',
    format: 'carousel',
    persona: { name: 'PCOS Warrior Shreya', avatar: '👩🏽', segment: 'Women 25-35' },
    compositeScore: 89,
    confidence: 91,
    recommendation: 'produce',
    hook: 'Your hormones deserve natural support',
    keyMessages: [
      'Adaptogenic support for hormonal balance',
      'Reduces stress-related hormonal fluctuations',
      'Complementary to medical treatment - not a replacement',
    ],
    dos: ['Be medically accurate and careful', 'Include doctor consultation reminder', 'Show supportive messaging'],
    donts: ['Don\'t promise PCOS cure', 'Avoid oversimplifying hormonal issues'],
    languageTips: ['Hormonal balance naturally', 'Doctor ke saath, supplement ke saath', 'Body ko samjho'],
    tone: 'Supportive, informed, empowering',
    visualDirection: 'Warm, feminine colors, self-care setting, empowerment imagery',
  },
  {
    id: 'tafp-012',
    theme: 'Women\'s Health',
    angle: 'Menopause Support',
    format: 'video',
    persona: { name: 'Graceful Transition Sunita', avatar: '👩🏽‍🦳', segment: 'Women 45+' },
    compositeScore: 54,
    confidence: 60,
    recommendation: 'kill',
    hook: 'Embrace this phase with natural support',
    keyMessages: [
      'Support for hot flashes and mood changes',
      'Natural adaptogen for life transitions',
      'Trusted by women going through similar journeys',
    ],
    dos: ['Be respectful and dignified', 'Include community support angle', 'Show graceful aging'],
    donts: ['Don\'t make menopause seem like a disease', 'Avoid anti-aging language'],
    languageTips: ['Natural transition', 'Iss safar mein saath', 'Body ka respect'],
    tone: 'Respectful, supportive, dignified',
    visualDirection: 'Elegant setting, confident mature women, warm supportive imagery',
  },
];

const MOCK_HIGH_LIFT_THEMES: ThemeLift[] = [
  { id: 'theme-001', name: 'Natural Immunity', liftPp: 21.4, avgScore: 79, sharePct: 28, sampleSize: 12400 },
  { id: 'theme-002', name: 'Energy & Vitality', liftPp: 18.7, avgScore: 81, sharePct: 24, sampleSize: 10800 },
  { id: 'theme-003', name: 'Women\'s Health', liftPp: 15.2, avgScore: 72, sharePct: 18, sampleSize: 8200 },
];

const MOCK_LOW_LIFT_THEMES: ThemeLift[] = [
  { id: 'theme-004', name: 'Corporate Burnout', liftPp: -8.3, avgScore: 58, sharePct: 12, sampleSize: 5400 },
  { id: 'theme-005', name: 'Menopause Support', liftPp: -12.1, avgScore: 54, sharePct: 8, sampleSize: 3600 },
  { id: 'theme-006', name: 'General Wellness', liftPp: -5.6, avgScore: 62, sharePct: 10, sampleSize: 4500 },
];

const MOCK_PORTFOLIO_STATS: PortfolioStats = {
  totalSegments: 8,
  campaignsAnalyzed: 24,
  recommendedAds: 47,
  engagedPeople: 2340000,
};

const MOCK_SEGMENTS: Segment[] = [
  {
    id: 'seg-001',
    name: 'Urban Health Seekers',
    engagementPct: 78,
    recommendation: 'keep',
    icon: '🏙️',
    resonatingAds: [
      { id: 'ad-001', name: 'Morning Immunity Ritual', reachPct: 34 },
      { id: 'ad-002', name: 'Office Energy Boost', reachPct: 28 },
      { id: 'ad-003', name: 'Sleep Better Tonight', reachPct: 16 },
    ],
  },
  {
    id: 'seg-002',
    name: 'Fitness Enthusiasts',
    engagementPct: 82,
    recommendation: 'keep',
    icon: '💪',
    resonatingAds: [
      { id: 'ad-004', name: 'Pre-Workout Natural', reachPct: 41 },
      { id: 'ad-005', name: 'Recovery & Gains', reachPct: 32 },
      { id: 'ad-006', name: 'Sustained Energy', reachPct: 27 },
    ],
  },
  {
    id: 'seg-003',
    name: 'Traditional Wellness',
    engagementPct: 65,
    recommendation: 'keep',
    icon: '🪷',
    resonatingAds: [
      { id: 'ad-007', name: 'Ayurvedic Heritage', reachPct: 38 },
      { id: 'ad-008', name: 'Grandmother\'s Secret', reachPct: 27 },
    ],
  },
  {
    id: 'seg-004',
    name: 'Working Professionals',
    engagementPct: 71,
    recommendation: 'keep',
    icon: '👔',
    resonatingAds: [
      { id: 'ad-009', name: '3PM Meeting Ready', reachPct: 36 },
      { id: 'ad-010', name: 'Stress-Free Success', reachPct: 29 },
      { id: 'ad-011', name: 'WFH Wellness', reachPct: 18 },
    ],
  },
  {
    id: 'seg-005',
    name: 'New Parents',
    engagementPct: 52,
    recommendation: 'cut',
    icon: '👶',
    resonatingAds: [
      { id: 'ad-012', name: 'Energy for Kids', reachPct: 24 },
      { id: 'ad-013', name: 'Sleep When Baby Sleeps', reachPct: 18 },
    ],
  },
  {
    id: 'seg-006',
    name: 'Students',
    engagementPct: 58,
    recommendation: 'keep',
    icon: '📚',
    resonatingAds: [
      { id: 'ad-014', name: 'Exam Season Support', reachPct: 31 },
      { id: 'ad-015', name: 'Focus & Memory', reachPct: 27 },
    ],
  },
  {
    id: 'seg-007',
    name: 'Senior Citizens',
    engagementPct: 38,
    recommendation: 'cut',
    icon: '👴',
    resonatingAds: [
      { id: 'ad-016', name: 'Daily Vitality', reachPct: 22 },
    ],
  },
  {
    id: 'seg-008',
    name: 'Women 25-40',
    engagementPct: 74,
    recommendation: 'keep',
    icon: '👩',
    resonatingAds: [
      { id: 'ad-017', name: 'Hormonal Balance', reachPct: 35 },
      { id: 'ad-018', name: 'Self-Care Routine', reachPct: 28 },
      { id: 'ad-019', name: 'Energy for Everything', reachPct: 21 },
    ],
  },
];

// ============================================================================
// COMPONENTS
// ============================================================================

function SessionSelector({
  sessions,
  selectedId,
  onSelect,
}: {
  sessions: typeof MOCK_SESSIONS;
  selectedId: string;
  onSelect: (id: string) => void;
}) {
  const selected = sessions.find((s) => s.id === selectedId);

  return (
    <div className="flex flex-wrap items-center gap-3">
      <select
        value={selectedId}
        onChange={(e) => onSelect(e.target.value)}
        className="input min-w-[240px] text-sm font-medium"
      >
        {sessions.map((session) => (
          <option key={session.id} value={session.id}>
            {session.name}
          </option>
        ))}
      </select>

      {selected && (
        <div className="flex items-center gap-2">
          <span className="badge badge-primary">
            {selected.category}
          </span>
          <span className="px-2 py-1 text-xs font-medium rounded-md bg-[var(--color-accent-subtle)] text-[var(--color-accent)]">
            {selected.geo}
          </span>
          <span
            className={`px-2 py-1 text-xs font-medium rounded-md ${
              selected.status === 'active'
                ? 'bg-[var(--color-success-subtle)] text-[var(--color-success)]'
                : selected.status === 'completed'
                ? 'bg-[var(--color-secondary)]/20 text-[var(--color-secondary)]'
                : 'bg-[var(--color-surface-2)] text-[var(--color-text-muted)]'
            }`}
          >
            {selected.status}
          </span>
        </div>
      )}
    </div>
  );
}

function StatusBadge({ produce, revise, kill }: { produce: number; revise: number; kill: number }) {
  return (
    <div className="flex items-center gap-4 px-4 py-2 rounded-lg bg-[var(--color-surface-1)] border border-[var(--color-border-subtle)]">
      <div className="flex items-center gap-2">
        <span className="w-2.5 h-2.5 rounded-full bg-[var(--color-success)]" />
        <span className="text-sm font-semibold text-[var(--color-success)] tabular-nums">{produce}</span>
        <span className="text-xs text-[var(--color-text-muted)]">Produce</span>
      </div>
      <div className="w-px h-4 bg-[var(--color-border)]" />
      <div className="flex items-center gap-2">
        <span className="w-2.5 h-2.5 rounded-full bg-[var(--color-warning)]" />
        <span className="text-sm font-semibold text-[var(--color-warning)] tabular-nums">{revise}</span>
        <span className="text-xs text-[var(--color-text-muted)]">Revise</span>
      </div>
      <div className="w-px h-4 bg-[var(--color-border)]" />
      <div className="flex items-center gap-2">
        <span className="w-2.5 h-2.5 rounded-full bg-[var(--color-error)]" />
        <span className="text-sm font-semibold text-[var(--color-error)] tabular-nums">{kill}</span>
        <span className="text-xs text-[var(--color-text-muted)]">Kill</span>
      </div>
    </div>
  );
}

// ============================================================================
// MAIN PAGE
// ============================================================================

export default function StrategyPage() {
  const [selectedSessionId, setSelectedSessionId] = useState(MOCK_SESSIONS[0].id);
  const [selectedCell, setSelectedCell] = useState<TAFPCell | null>(null);

  const produceCount = MOCK_TAFP_CELLS.filter((c) => c.recommendation === RECOMMENDATIONS.PRODUCE).length;
  const reviseCount = MOCK_TAFP_CELLS.filter((c) => c.recommendation === RECOMMENDATIONS.REVISE).length;
  const killCount = MOCK_TAFP_CELLS.filter((c) => c.recommendation === RECOMMENDATIONS.KILL).length;

  const handleCellClick = (cell: TAFPCell) => {
    setSelectedCell(cell);
  };

  const handleCloseBrief = () => {
    setSelectedCell(null);
  };

  const handleSendToCreative = () => {
    // Mock action
    alert(`Sending "${selectedCell?.angle}" brief to creative team...`);
  };

  const handleDownloadPDF = () => {
    // Mock action
    alert(`Downloading PDF for "${selectedCell?.angle}"...`);
  };

  const handleRevise = () => {
    // Mock action
    alert(`Opening revision editor for "${selectedCell?.angle}"...`);
  };

  return (
    <div className="min-h-screen bg-[var(--color-background)] p-6 lg:p-8">
      {/* Page Header */}
      <header className="mb-8">
        <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-6">
          <div>
            <h1 className="font-display text-3xl lg:text-4xl font-medium tracking-tight text-[var(--color-text-primary)]">
              Strategy Dashboard
            </h1>
            <p className="mt-2 text-[var(--color-text-secondary)] flex items-center gap-2">
              <span className="inline-block w-1.5 h-1.5 rounded-full bg-[var(--color-primary)]" />
              TAFP Matrix — Theme × Angle × Format × Persona
            </p>
          </div>

          <div className="flex flex-col sm:flex-row items-start sm:items-center gap-4">
            <SessionSelector
              sessions={MOCK_SESSIONS}
              selectedId={selectedSessionId}
              onSelect={setSelectedSessionId}
            />
            <StatusBadge produce={produceCount} revise={reviseCount} kill={killCount} />
          </div>
        </div>
      </header>

      {/* Main Content Grid */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 lg:gap-8">
        {/* Left Column - TAFP Matrix */}
        <section className="xl:col-span-7">
          <div className="surface p-5 lg:p-6">
            <div className="flex items-center justify-between mb-6">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-lg bg-[var(--color-primary-subtle)] flex items-center justify-center">
                  <svg className="w-5 h-5 text-[var(--color-primary)]" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2H6a2 2 0 01-2-2V6zM14 6a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2h-2a2 2 0 01-2-2V6zM4 16a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2H6a2 2 0 01-2-2v-2zM14 16a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2h-2a2 2 0 01-2-2v-2z" />
                  </svg>
                </div>
                <div>
                  <h2 className="font-display text-xl font-medium text-[var(--color-text-primary)]">
                    TAFP Matrix
                  </h2>
                  <p className="text-sm text-[var(--color-text-muted)]">
                    Click any cell to view creative brief
                  </p>
                </div>
              </div>
              <span className="px-3 py-1.5 text-xs font-medium rounded-full bg-[var(--color-surface-2)] text-[var(--color-text-secondary)] border border-[var(--color-border-subtle)]">
                {MOCK_TAFP_CELLS.length} combinations
              </span>
            </div>

            <TAFPMatrix
              cells={MOCK_TAFP_CELLS}
              onCellClick={handleCellClick}
              selectedCellId={selectedCell?.id ?? null}
            />
          </div>
        </section>

        {/* Right Column - Insights & Portfolio */}
        <aside className="xl:col-span-5 space-y-6">
          {/* Brief Card (when cell selected) */}
          {selectedCell && (
            <BriefCard
              cell={selectedCell}
              onClose={handleCloseBrief}
              onSendToCreative={handleSendToCreative}
              onDownloadPDF={handleDownloadPDF}
              onRevise={handleRevise}
            />
          )}

          {/* Decision Insights */}
          <DecisionInsights
            baseline={4.2}
            highLiftThemes={MOCK_HIGH_LIFT_THEMES}
            lowLiftThemes={MOCK_LOW_LIFT_THEMES}
          />

          {/* Behavioral Portfolio */}
          <BehavioralPortfolio
            stats={MOCK_PORTFOLIO_STATS}
            segments={MOCK_SEGMENTS}
          />
        </aside>
      </div>
    </div>
  );
}
