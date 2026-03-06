'use client';

import { useState } from 'react';

// ============================================================================
// TYPES
// ============================================================================

type PlanTier = 'intelligence' | 'operator' | 'orchestrator';
type UserRole = 'admin' | 'analyst' | 'viewer';

interface TeamMember {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  avatar: string;
  joinedAt: string;
}

interface UsageDataPoint {
  week: string;
  credits: number;
}

// ============================================================================
// MOCK DATA
// ============================================================================

const MOCK_ORG = {
  name: 'Bharath Digital Health',
  planTier: 'operator' as PlanTier,
  sessionCredits: 847,
  totalCredits: 1000,
};

const MOCK_API_KEYS = {
  metaAdAccount: 'act_123456789012345',
  youtubeApiKey: 'AIza***************************Yk2Q',
  redditClientId: 'redd***************abc',
};

const MOCK_LLM_CONFIG = {
  selectedModel: 'claude-sonnet-4-5-20250929',
  totalCostUsd: 142.87,
  tokensUsed: 2_340_000,
  avgCostPerSession: 1.82,
};

const MOCK_TEAM: TeamMember[] = [
  {
    id: 'u-001',
    name: 'Priya Sharma',
    email: 'priya@bharathdigital.in',
    role: 'admin',
    avatar: '👩🏽‍💼',
    joinedAt: '2024-01-01',
  },
  {
    id: 'u-002',
    name: 'Rahul Verma',
    email: 'rahul@bharathdigital.in',
    role: 'analyst',
    avatar: '👨🏽‍💻',
    joinedAt: '2024-01-15',
  },
  {
    id: 'u-003',
    name: 'Ananya Patel',
    email: 'ananya@bharathdigital.in',
    role: 'analyst',
    avatar: '👩🏽‍🔬',
    joinedAt: '2024-02-01',
  },
  {
    id: 'u-004',
    name: 'Vikram Singh',
    email: 'vikram@bharathdigital.in',
    role: 'viewer',
    avatar: '👨🏽',
    joinedAt: '2024-02-15',
  },
];

const MOCK_USAGE: UsageDataPoint[] = [
  { week: 'Week 1', credits: 120 },
  { week: 'Week 2', credits: 85 },
  { week: 'Week 3', credits: 145 },
  { week: 'Week 4', credits: 92 },
  { week: 'Week 5', credits: 178 },
  { week: 'Week 6', credits: 110 },
  { week: 'Week 7', credits: 135 },
  { week: 'Week 8', credits: 88 },
];

const PLAN_FEATURES = {
  intelligence: {
    name: 'Intelligence',
    price: '₹49,999/mo',
    features: ['CISE Pack Builder', 'Basic Demographics', '100 sessions/mo'],
  },
  operator: {
    name: 'Operator',
    price: '₹99,999/mo',
    features: ['Everything in Intelligence', 'Strategy Engine', 'Persona Jury', '500 sessions/mo'],
  },
  orchestrator: {
    name: 'Orchestrator',
    price: '₹1,99,999/mo',
    features: ['Everything in Operator', 'Shadow Mode', 'Calibration Engine', 'Unlimited sessions'],
  },
};

// ============================================================================
// COMPONENTS
// ============================================================================

function SectionHeader({ icon, title, description }: { icon: React.ReactNode; title: string; description: string }) {
  return (
    <div className="flex items-center gap-3 mb-6">
      <div className="w-10 h-10 rounded-lg bg-purple-500/20 flex items-center justify-center text-purple-400">
        {icon}
      </div>
      <div>
        <h2 className="font-bold text-white">{title}</h2>
        <p className="text-sm text-zinc-500">{description}</p>
      </div>
    </div>
  );
}

function OrganizationSection() {
  const creditsPercentage = (MOCK_ORG.sessionCredits / MOCK_ORG.totalCredits) * 100;

  return (
    <div className="bg-[#141428] rounded-xl border border-zinc-700 p-6">
      <SectionHeader
        icon={
          <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4" />
          </svg>
        }
        title="Organization"
        description="Manage your organization details"
      />

      <div className="space-y-4">
        <div>
          <label className="block text-sm text-zinc-400 mb-1">Organization Name</label>
          <input
            type="text"
            defaultValue={MOCK_ORG.name}
            className="w-full bg-zinc-800 border border-zinc-700 rounded-lg px-3 py-2 text-white text-sm focus:border-purple-500 focus:outline-none"
          />
        </div>

        <div className="flex items-center justify-between">
          <span className="text-sm text-zinc-400">Plan Tier</span>
          <span className={`px-3 py-1 rounded-full text-sm font-medium ${
            MOCK_ORG.planTier === 'orchestrator'
              ? 'bg-purple-500/20 text-purple-400'
              : MOCK_ORG.planTier === 'operator'
              ? 'bg-blue-500/20 text-blue-400'
              : 'bg-zinc-500/20 text-zinc-400'
          }`}>
            {PLAN_FEATURES[MOCK_ORG.planTier].name}
          </span>
        </div>

        <div>
          <div className="flex items-center justify-between mb-2">
            <span className="text-sm text-zinc-400">Session Credits</span>
            <span className="text-sm text-white font-mono">
              {MOCK_ORG.sessionCredits} / {MOCK_ORG.totalCredits}
            </span>
          </div>
          <div className="h-2 bg-zinc-800 rounded-full overflow-hidden">
            <div
              className="h-full bg-gradient-to-r from-purple-500 to-pink-500 rounded-full transition-all"
              style={{ width: `${creditsPercentage}%` }}
            />
          </div>
          <p className="text-xs text-zinc-500 mt-1">Resets on March 1, 2024</p>
        </div>
      </div>
    </div>
  );
}

function ApiKeysSection() {
  const [showMeta, setShowMeta] = useState(false);
  const [showYoutube, setShowYoutube] = useState(false);
  const [showReddit, setShowReddit] = useState(false);

  const maskKey = (key: string, show: boolean) => {
    if (show) return key;
    return key.slice(0, 4) + '•'.repeat(key.length - 8) + key.slice(-4);
  };

  return (
    <div className="bg-[#141428] rounded-xl border border-zinc-700 p-6">
      <SectionHeader
        icon={
          <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 7a2 2 0 012 2m4 0a6 6 0 01-7.743 5.743L11 17H9v2H7v2H4a1 1 0 01-1-1v-2.586a1 1 0 01.293-.707l5.964-5.964A6 6 0 1121 9z" />
          </svg>
        }
        title="API Keys"
        description="Manage your connected services"
      />

      <div className="space-y-4">
        {/* Meta Ad Account */}
        <div className="p-4 bg-zinc-800/50 rounded-lg">
          <div className="flex items-center justify-between mb-2">
            <div className="flex items-center gap-2">
              <svg className="w-5 h-5 text-blue-400" viewBox="0 0 24 24" fill="currentColor">
                <path d="M12 2.04c-5.5 0-10 4.49-10 10.02 0 5 3.66 9.15 8.44 9.9v-7H7.9v-2.9h2.54V9.85c0-2.51 1.49-3.89 3.78-3.89 1.09 0 2.23.19 2.23.19v2.47h-1.26c-1.24 0-1.63.77-1.63 1.56v1.88h2.78l-.45 2.9h-2.33v7a10 10 0 008.44-9.9c0-5.53-4.5-10.02-10-10.02z"/>
              </svg>
              <span className="text-sm font-medium text-white">Meta Ad Account</span>
            </div>
            <span className="px-2 py-0.5 bg-emerald-500/20 text-emerald-400 rounded text-xs">Connected</span>
          </div>
          <div className="flex items-center gap-2">
            <code className="flex-1 text-xs bg-zinc-900 px-2 py-1 rounded text-zinc-400 font-mono">
              {maskKey(MOCK_API_KEYS.metaAdAccount, showMeta)}
            </code>
            <button
              onClick={() => setShowMeta(!showMeta)}
              className="p-1 text-zinc-500 hover:text-zinc-300"
            >
              <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d={showMeta ? "M13.875 18.825A10.05 10.05 0 0112 19c-4.478 0-8.268-2.943-9.543-7a9.97 9.97 0 011.563-3.029m5.858.908a3 3 0 114.243 4.243M9.878 9.878l4.242 4.242M9.88 9.88l-3.29-3.29m7.532 7.532l3.29 3.29M3 3l3.59 3.59m0 0A9.953 9.953 0 0112 5c4.478 0 8.268 2.943 9.543 7a10.025 10.025 0 01-4.132 5.411m0 0L21 21" : "M15 12a3 3 0 11-6 0 3 3 0 016 0z M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z"} />
              </svg>
            </button>
          </div>
        </div>

        {/* YouTube API Key */}
        <div className="p-4 bg-zinc-800/50 rounded-lg">
          <div className="flex items-center justify-between mb-2">
            <div className="flex items-center gap-2">
              <svg className="w-5 h-5 text-red-400" viewBox="0 0 24 24" fill="currentColor">
                <path d="M23.498 6.186a3.016 3.016 0 0 0-2.122-2.136C19.505 3.545 12 3.545 12 3.545s-7.505 0-9.377.505A3.017 3.017 0 0 0 .502 6.186C0 8.07 0 12 0 12s0 3.93.502 5.814a3.016 3.016 0 0 0 2.122 2.136c1.871.505 9.376.505 9.376.505s7.505 0 9.377-.505a3.015 3.015 0 0 0 2.122-2.136C24 15.93 24 12 24 12s0-3.93-.502-5.814zM9.545 15.568V8.432L15.818 12l-6.273 3.568z"/>
              </svg>
              <span className="text-sm font-medium text-white">YouTube API Key</span>
            </div>
            <span className="px-2 py-0.5 bg-emerald-500/20 text-emerald-400 rounded text-xs">Connected</span>
          </div>
          <div className="flex items-center gap-2">
            <code className="flex-1 text-xs bg-zinc-900 px-2 py-1 rounded text-zinc-400 font-mono">
              {maskKey(MOCK_API_KEYS.youtubeApiKey, showYoutube)}
            </code>
            <button
              onClick={() => setShowYoutube(!showYoutube)}
              className="p-1 text-zinc-500 hover:text-zinc-300"
            >
              <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d={showYoutube ? "M13.875 18.825A10.05 10.05 0 0112 19c-4.478 0-8.268-2.943-9.543-7a9.97 9.97 0 011.563-3.029m5.858.908a3 3 0 114.243 4.243M9.878 9.878l4.242 4.242M9.88 9.88l-3.29-3.29m7.532 7.532l3.29 3.29M3 3l3.59 3.59m0 0A9.953 9.953 0 0112 5c4.478 0 8.268 2.943 9.543 7a10.025 10.025 0 01-4.132 5.411m0 0L21 21" : "M15 12a3 3 0 11-6 0 3 3 0 016 0z M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z"} />
              </svg>
            </button>
          </div>
        </div>

        {/* Reddit Client ID */}
        <div className="p-4 bg-zinc-800/50 rounded-lg">
          <div className="flex items-center justify-between mb-2">
            <div className="flex items-center gap-2">
              <svg className="w-5 h-5 text-orange-400" viewBox="0 0 24 24" fill="currentColor">
                <path d="M12 0A12 12 0 0 0 0 12a12 12 0 0 0 12 12 12 12 0 0 0 12-12A12 12 0 0 0 12 0zm5.01 4.744c.688 0 1.25.561 1.25 1.249a1.25 1.25 0 0 1-2.498.056l-2.597-.547-.8 3.747c1.824.07 3.48.632 4.674 1.488.308-.309.73-.491 1.207-.491.968 0 1.754.786 1.754 1.754 0 .716-.435 1.333-1.01 1.614a3.111 3.111 0 0 1 .042.52c0 2.694-3.13 4.87-7.004 4.87-3.874 0-7.004-2.176-7.004-4.87 0-.183.015-.366.043-.534A1.748 1.748 0 0 1 4.028 12c0-.968.786-1.754 1.754-1.754.463 0 .898.196 1.207.49 1.207-.883 2.878-1.43 4.744-1.487l.885-4.182a.342.342 0 0 1 .14-.197.35.35 0 0 1 .238-.042l2.906.617a1.214 1.214 0 0 1 1.108-.701zM9.25 12C8.561 12 8 12.562 8 13.25c0 .687.561 1.248 1.25 1.248.687 0 1.248-.561 1.248-1.249 0-.688-.561-1.249-1.249-1.249zm5.5 0c-.687 0-1.248.561-1.248 1.25 0 .687.561 1.248 1.249 1.248.688 0 1.249-.561 1.249-1.249 0-.687-.562-1.249-1.25-1.249zm-5.466 3.99a.327.327 0 0 0-.231.094.33.33 0 0 0 0 .463c.842.842 2.484.913 2.961.913.477 0 2.105-.056 2.961-.913a.361.361 0 0 0 .029-.463.33.33 0 0 0-.464 0c-.547.533-1.684.73-2.512.73-.828 0-1.979-.196-2.512-.73a.326.326 0 0 0-.232-.095z"/>
              </svg>
              <span className="text-sm font-medium text-white">Reddit Client ID</span>
            </div>
            <span className="px-2 py-0.5 bg-emerald-500/20 text-emerald-400 rounded text-xs">Connected</span>
          </div>
          <div className="flex items-center gap-2">
            <code className="flex-1 text-xs bg-zinc-900 px-2 py-1 rounded text-zinc-400 font-mono">
              {maskKey(MOCK_API_KEYS.redditClientId, showReddit)}
            </code>
            <button
              onClick={() => setShowReddit(!showReddit)}
              className="p-1 text-zinc-500 hover:text-zinc-300"
            >
              <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d={showReddit ? "M13.875 18.825A10.05 10.05 0 0112 19c-4.478 0-8.268-2.943-9.543-7a9.97 9.97 0 011.563-3.029m5.858.908a3 3 0 114.243 4.243M9.878 9.878l4.242 4.242M9.88 9.88l-3.29-3.29m7.532 7.532l3.29 3.29M3 3l3.59 3.59m0 0A9.953 9.953 0 0112 5c4.478 0 8.268 2.943 9.543 7a10.025 10.025 0 01-4.132 5.411m0 0L21 21" : "M15 12a3 3 0 11-6 0 3 3 0 016 0z M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z"} />
              </svg>
            </button>
          </div>
        </div>

        <button className="w-full py-2 border border-dashed border-zinc-700 rounded-lg text-zinc-500 hover:text-zinc-400 hover:border-zinc-600 transition-colors text-sm">
          + Add API Key
        </button>
      </div>
    </div>
  );
}

function LLMConfigSection() {
  const models = [
    { id: 'claude-opus-4-5-20251101', name: 'Claude Opus 4.5', costPer1k: 0.015 },
    { id: 'claude-sonnet-4-5-20250929', name: 'Claude Sonnet 4.5', costPer1k: 0.003 },
    { id: 'claude-haiku-4-5-20251001', name: 'Claude Haiku 4.5', costPer1k: 0.00025 },
    { id: 'gpt-4-turbo', name: 'GPT-4 Turbo', costPer1k: 0.01 },
    { id: 'gemini-pro', name: 'Gemini Pro', costPer1k: 0.00125 },
  ];

  return (
    <div className="bg-[#141428] rounded-xl border border-zinc-700 p-6">
      <SectionHeader
        icon={
          <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9.75 17L9 20l-1 1h8l-1-1-.75-3M3 13h18M5 17h14a2 2 0 002-2V5a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
          </svg>
        }
        title="LLM Configuration"
        description="Model selection and cost tracking"
      />

      <div className="space-y-4">
        <div>
          <label className="block text-sm text-zinc-400 mb-2">Primary Model</label>
          <select
            defaultValue={MOCK_LLM_CONFIG.selectedModel}
            className="w-full bg-zinc-800 border border-zinc-700 rounded-lg px-3 py-2 text-white text-sm focus:border-purple-500 focus:outline-none"
          >
            {models.map((model) => (
              <option key={model.id} value={model.id}>
                {model.name} (${model.costPer1k}/1K tokens)
              </option>
            ))}
          </select>
        </div>

        <div className="grid grid-cols-3 gap-4">
          <div className="p-3 bg-zinc-800/50 rounded-lg text-center">
            <div className="text-xl font-bold text-white">${MOCK_LLM_CONFIG.totalCostUsd}</div>
            <div className="text-xs text-zinc-500">Total Cost (USD)</div>
          </div>
          <div className="p-3 bg-zinc-800/50 rounded-lg text-center">
            <div className="text-xl font-bold text-white">{(MOCK_LLM_CONFIG.tokensUsed / 1_000_000).toFixed(1)}M</div>
            <div className="text-xs text-zinc-500">Tokens Used</div>
          </div>
          <div className="p-3 bg-zinc-800/50 rounded-lg text-center">
            <div className="text-xl font-bold text-white">${MOCK_LLM_CONFIG.avgCostPerSession}</div>
            <div className="text-xs text-zinc-500">Avg/Session</div>
          </div>
        </div>
      </div>
    </div>
  );
}

function TeamSection() {
  const [inviteEmail, setInviteEmail] = useState('');

  const roleColors: Record<UserRole, string> = {
    admin: 'bg-purple-500/20 text-purple-400',
    analyst: 'bg-blue-500/20 text-blue-400',
    viewer: 'bg-zinc-500/20 text-zinc-400',
  };

  return (
    <div className="bg-[#141428] rounded-xl border border-zinc-700 p-6">
      <SectionHeader
        icon={
          <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4.354a4 4 0 110 5.292M15 21H3v-1a6 6 0 0112 0v1zm0 0h6v-1a6 6 0 00-9-5.197M13 7a4 4 0 11-8 0 4 4 0 018 0z" />
          </svg>
        }
        title="Team"
        description="Invite and manage team members"
      />

      {/* Invite Form */}
      <div className="flex gap-2 mb-4">
        <input
          type="email"
          value={inviteEmail}
          onChange={(e) => setInviteEmail(e.target.value)}
          placeholder="email@example.com"
          className="flex-1 bg-zinc-800 border border-zinc-700 rounded-lg px-3 py-2 text-white text-sm focus:border-purple-500 focus:outline-none"
        />
        <select className="bg-zinc-800 border border-zinc-700 rounded-lg px-3 py-2 text-white text-sm focus:border-purple-500 focus:outline-none">
          <option value="viewer">Viewer</option>
          <option value="analyst">Analyst</option>
          <option value="admin">Admin</option>
        </select>
        <button className="px-4 py-2 bg-purple-500 text-white rounded-lg hover:bg-purple-600 transition-colors text-sm">
          Invite
        </button>
      </div>

      {/* Team List */}
      <div className="space-y-2">
        {MOCK_TEAM.map((member) => (
          <div
            key={member.id}
            className="flex items-center justify-between p-3 bg-zinc-800/50 rounded-lg"
          >
            <div className="flex items-center gap-3">
              <span className="text-2xl">{member.avatar}</span>
              <div>
                <div className="text-sm font-medium text-white">{member.name}</div>
                <div className="text-xs text-zinc-500">{member.email}</div>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <span className={`px-2 py-0.5 rounded text-xs ${roleColors[member.role]}`}>
                {member.role}
              </span>
              <button className="p-1 text-zinc-500 hover:text-zinc-300">
                <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 5v.01M12 12v.01M12 19v.01M12 6a1 1 0 110-2 1 1 0 010 2zm0 7a1 1 0 110-2 1 1 0 010 2zm0 7a1 1 0 110-2 1 1 0 010 2z" />
                </svg>
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function BillingSection() {
  const maxCredits = Math.max(...MOCK_USAGE.map((d) => d.credits));

  return (
    <div className="bg-[#141428] rounded-xl border border-zinc-700 p-6">
      <SectionHeader
        icon={
          <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 10h18M7 15h1m4 0h1m-7 4h12a3 3 0 003-3V8a3 3 0 00-3-3H6a3 3 0 00-3 3v8a3 3 0 003 3z" />
          </svg>
        }
        title="Billing"
        description="Plan and usage overview"
      />

      {/* Current Plan */}
      <div className="p-4 bg-gradient-to-r from-purple-500/10 to-pink-500/10 border border-purple-500/30 rounded-lg mb-4">
        <div className="flex items-center justify-between mb-2">
          <span className="text-lg font-bold text-white">{PLAN_FEATURES[MOCK_ORG.planTier].name}</span>
          <span className="text-sm text-zinc-400">{PLAN_FEATURES[MOCK_ORG.planTier].price}</span>
        </div>
        <ul className="text-xs text-zinc-400 space-y-1">
          {PLAN_FEATURES[MOCK_ORG.planTier].features.map((feature, idx) => (
            <li key={idx} className="flex items-center gap-1">
              <svg className="w-3 h-3 text-emerald-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
              </svg>
              {feature}
            </li>
          ))}
        </ul>
      </div>

      {/* Usage Chart */}
      <div className="mb-4">
        <div className="text-sm text-zinc-400 mb-2">Credits Used (Last 8 Weeks)</div>
        <div className="flex items-end gap-1 h-24">
          {MOCK_USAGE.map((data, idx) => (
            <div key={idx} className="flex-1 flex flex-col items-center gap-1">
              <div
                className="w-full bg-gradient-to-t from-purple-500 to-pink-500 rounded-t"
                style={{ height: `${(data.credits / maxCredits) * 100}%` }}
              />
              <span className="text-[10px] text-zinc-600">{data.week.replace('Week ', 'W')}</span>
            </div>
          ))}
        </div>
      </div>

      {/* Upgrade CTA */}
      {MOCK_ORG.planTier !== 'orchestrator' && (
        <button className="w-full py-3 bg-gradient-to-r from-purple-500 to-pink-500 text-white rounded-lg hover:opacity-90 transition-opacity text-sm font-medium">
          Upgrade to {MOCK_ORG.planTier === 'intelligence' ? 'Operator' : 'Orchestrator'}
        </button>
      )}
    </div>
  );
}

function DataRetentionSection() {
  return (
    <div className="bg-[#141428] rounded-xl border border-zinc-700 p-6">
      <SectionHeader
        icon={
          <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z" />
          </svg>
        }
        title="Data Retention & DPDP Compliance"
        description="Manage data privacy per DPDP Act 2023"
      />

      <div className="space-y-4">
        {/* Retention Period */}
        <div>
          <label className="block text-sm text-zinc-400 mb-2">Data Retention Period</label>
          <select className="w-full bg-zinc-800 border border-zinc-700 rounded-lg px-3 py-2 text-white text-sm focus:border-purple-500 focus:outline-none">
            <option value="30">30 days</option>
            <option value="90">90 days</option>
            <option value="180" selected>180 days (Recommended)</option>
            <option value="365">1 year</option>
          </select>
          <p className="text-xs text-zinc-500 mt-1">
            Older data will be automatically anonymized per DPDP Act requirements
          </p>
        </div>

        {/* Compliance Status */}
        <div className="p-3 bg-emerald-500/10 border border-emerald-500/30 rounded-lg">
          <div className="flex items-center gap-2 mb-2">
            <svg className="w-5 h-5 text-emerald-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
            </svg>
            <span className="text-sm font-medium text-emerald-400">DPDP Compliant</span>
          </div>
          <p className="text-xs text-zinc-400">
            Your organization meets all Digital Personal Data Protection Act 2023 requirements.
            Last audit: February 28, 2024
          </p>
        </div>

        {/* Data Deletion Requests */}
        <div>
          <div className="flex items-center justify-between mb-2">
            <span className="text-sm text-zinc-400">Pending Deletion Requests</span>
            <span className="px-2 py-0.5 bg-amber-500/20 text-amber-400 rounded text-xs">2 pending</span>
          </div>
          <button className="text-sm text-purple-400 hover:text-purple-300 transition-colors">
            View & process requests →
          </button>
        </div>

        {/* Request Data Deletion */}
        <div className="pt-4 border-t border-zinc-700">
          <button className="w-full py-2 border border-red-500/50 text-red-400 rounded-lg hover:bg-red-500/10 transition-colors text-sm">
            Request Complete Data Deletion
          </button>
          <p className="text-xs text-zinc-500 mt-2 text-center">
            This action is irreversible and will delete all organization data within 30 days
          </p>
        </div>
      </div>
    </div>
  );
}

// ============================================================================
// MAIN PAGE
// ============================================================================

export default function SettingsPage() {
  return (
    <div className="min-h-screen bg-[#0a0a1a] p-6">
      {/* Header */}
      <div className="mb-8">
        <h1 className="text-2xl font-bold bg-gradient-to-r from-purple-400 to-pink-400 bg-clip-text text-transparent">
          Settings
        </h1>
        <p className="text-zinc-500 mt-1">
          Manage your organization, team, and compliance settings
        </p>
      </div>

      {/* Main Grid */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
        <div className="space-y-6">
          <OrganizationSection />
          <ApiKeysSection />
          <LLMConfigSection />
        </div>
        <div className="space-y-6">
          <TeamSection />
          <BillingSection />
          <DataRetentionSection />
        </div>
      </div>
    </div>
  );
}
