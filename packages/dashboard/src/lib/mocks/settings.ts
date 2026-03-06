/**
 * Mock data for Settings page
 * Move to real API calls when backend is ready
 */

// ============================================================================
// TYPES
// ============================================================================

export type PlanTier = 'intelligence' | 'operator' | 'orchestrator';
export type UserRole = 'admin' | 'analyst' | 'viewer';

export interface TeamMember {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  avatar: string;
  joinedAt: string;
}

export interface UsageDataPoint {
  week: string;
  credits: number;
}

// ============================================================================
// MOCK DATA
// ============================================================================

export const MOCK_ORG = {
  name: 'Bharath Digital Health',
  planTier: 'operator' as PlanTier,
  sessionCredits: 847,
  totalCredits: 1000,
};

export const MOCK_API_KEYS = {
  metaAdAccount: 'act_••••••••••••••••',
  youtubeApiKey: 'sk-••••••••••••••••••••••••••••',
  redditClientId: 'sk-••••••••••••••••',
};

export const MOCK_LLM_CONFIG = {
  selectedModel: 'claude-sonnet-4-5-20250929',
  totalCostUsd: 142.87,
  tokensUsed: 2_340_000,
  avgCostPerSession: 1.82,
};

export const MOCK_TEAM: TeamMember[] = [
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

export const MOCK_USAGE: UsageDataPoint[] = [
  { week: 'Week 1', credits: 120 },
  { week: 'Week 2', credits: 85 },
  { week: 'Week 3', credits: 145 },
  { week: 'Week 4', credits: 92 },
  { week: 'Week 5', credits: 178 },
  { week: 'Week 6', credits: 110 },
  { week: 'Week 7', credits: 135 },
  { week: 'Week 8', credits: 88 },
];

export const PLAN_FEATURES = {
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
