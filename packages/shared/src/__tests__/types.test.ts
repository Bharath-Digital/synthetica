import { describe, it, expect } from 'vitest';
import {
  // Types
  type ApiResponse,
  type PaginatedResponse,
  type PlanTier,
  type Organization,
  type Brand,
  type StrategySession,
  type Prediction,
  type CISESource,
  type CISEExtraction,
  type CISEPack,
  type PersonaConfig,
  type ShadowConnection,
  type ShadowReport,
  type AuthUser,
  // Constants
  INDIAN_GEOS,
  NCCS_CATEGORIES,
  SUPPORTED_CATEGORIES,
  PLAN_TIERS,
  INDIAN_STATES,
  UNION_TERRITORIES,
  NCCS_CLASSES,
  SUPPORTED_FORMATS,
  METRO_CITIES,
  TIER2_CITIES,
} from '../index.js';

describe('Type Exports', () => {
  it('should export ApiResponse type', () => {
    const response: ApiResponse<string> = { success: true, data: 'test' };
    expect(response.success).toBe(true);
  });

  it('should export PaginatedResponse type', () => {
    const response: PaginatedResponse<string> = {
      success: true,
      data: ['a', 'b'],
      pagination: { page: 1, pageSize: 10, total: 2, totalPages: 1 },
    };
    expect(response.pagination?.total).toBe(2);
  });

  it('should export Organization type', () => {
    const org: Organization = {
      id: 'org_123',
      name: 'Test Org',
      plan: 'operator',
      sessionCredits: 50,
      metaApiToken: null,
      createdAt: '2024-01-01',
      updatedAt: '2024-01-01',
    };
    expect(org.plan).toBe('operator');
  });

  it('should export Brand type', () => {
    const brand: Brand = {
      id: 'brd_123',
      orgId: 'org_123',
      name: 'Test Brand',
      category: 'beauty',
      targetGeo: ['maharashtra'],
      metaAdAccountId: null,
      cisePackId: null,
      createdAt: '2024-01-01',
    };
    expect(brand.category).toBe('beauty');
  });

  it('should export StrategySession type', () => {
    const session: StrategySession = {
      id: 'sess_123',
      brandId: 'brd_123',
      type: 'full_strategy',
      status: 'completed',
      theme: null,
      anglesCount: 5,
      formats: ['static_image'],
      personasCount: 10,
      jurySize: 100,
      llmCostUsd: 0.5,
      createdAt: '2024-01-01',
      completedAt: '2024-01-01',
    };
    expect(session.status).toBe('completed');
  });

  it('should export Prediction type', () => {
    const prediction: Prediction = {
      id: 'pred_123',
      sessionId: 'sess_123',
      angle: 'Value Champion',
      format: 'static_image',
      personaType: 'price_conscious',
      stage: 'awareness',
      score: 8.5,
      compositeScore: 82.3,
      percentileRank: 0.85,
      juryConsensus: 0.78,
      juryDetails: null,
      briefCard: null,
      actualPerformance: null,
      createdAt: '2024-01-01',
    };
    expect(prediction.score).toBe(8.5);
  });

  it('should export CISESource type', () => {
    const source: CISESource = {
      id: 'src_123',
      category: 'beauty',
      sourceType: 'review',
      platform: 'amazon',
      rawText: 'Great product!',
      url: 'https://amazon.in/review/123',
      scrapedAt: '2024-01-01',
      language: 'en',
    };
    expect(source.sourceType).toBe('review');
  });

  it('should export CISEExtraction type', () => {
    const extraction: CISEExtraction = {
      id: 'ext_123',
      sourceId: 'src_123',
      extractionType: 'pain_point',
      data: { text: 'Price too high' },
      modelUsed: 'gpt-4o-mini',
      confidence: 0.9,
      createdAt: '2024-01-01',
    };
    expect(extraction.extractionType).toBe('pain_point');
  });

  it('should export CISEPack type', () => {
    const pack: CISEPack = {
      id: 'cise_123',
      category: 'beauty',
      geo: 'IN',
      packData: {
        painPoints: [],
        desires: [],
        objections: [],
        triggers: [],
        languagePatterns: [],
        competitors: [],
      },
      sourcesCount: 100,
      builtAt: '2024-01-01',
      expiresAt: '2024-01-08',
    };
    expect(pack.sourcesCount).toBe(100);
  });

  it('should export PersonaConfig type', () => {
    const persona: PersonaConfig = {
      id: 'per_123',
      category: 'beauty',
      geo: 'IN',
      personaJson: {
        name: 'Priya',
        age: 28,
        gender: 'female',
        location: 'Mumbai',
        occupation: 'Software Engineer',
        income: '15-25 LPA',
        nccs: 'A1',
        psychographics: {
          values: ['quality'],
          interests: ['tech'],
          painPoints: ['time'],
          mediaConsumption: ['instagram'],
        },
        buyingBehavior: {
          triggers: ['sale'],
          barriers: ['price'],
          decisionFactors: ['reviews'],
          preferredChannels: ['online'],
        },
      },
      demographicSource: 'hces',
      accuracyTier: 'calibrated',
      calibrationScore: 0.85,
    };
    expect(persona.accuracyTier).toBe('calibrated');
  });

  it('should export ShadowConnection type', () => {
    const connection: ShadowConnection = {
      brandId: 'brd_123',
      adAccountId: 'act_123',
      accessToken: 'token',
      connectedAt: '2024-01-01',
      lastSyncAt: null,
    };
    expect(connection.brandId).toBe('brd_123');
  });

  it('should export ShadowReport type', () => {
    const report: ShadowReport = {
      brandId: 'brd_123',
      dateRange: { start: '2024-01-01', end: '2024-01-31' },
      campaigns: [],
      insights: [],
      recommendations: [],
    };
    expect(report.brandId).toBe('brd_123');
  });

  it('should export AuthUser type', () => {
    const user: AuthUser = {
      id: 'user_123',
      email: 'test@example.com',
      orgId: 'org_123',
      role: 'admin',
    };
    expect(user.role).toBe('admin');
  });
});

describe('INDIAN_GEOS', () => {
  it('should have exactly 36 entries (28 states + 8 UTs)', () => {
    expect(INDIAN_GEOS).toHaveLength(36);
  });

  it('should include all major states', () => {
    expect(INDIAN_GEOS).toContain('maharashtra');
    expect(INDIAN_GEOS).toContain('karnataka');
    expect(INDIAN_GEOS).toContain('tamil_nadu');
    expect(INDIAN_GEOS).toContain('uttar_pradesh');
    expect(INDIAN_GEOS).toContain('west_bengal');
    expect(INDIAN_GEOS).toContain('gujarat');
  });

  it('should include all union territories', () => {
    expect(INDIAN_GEOS).toContain('delhi');
    expect(INDIAN_GEOS).toContain('chandigarh_ut');
    expect(INDIAN_GEOS).toContain('puducherry');
    expect(INDIAN_GEOS).toContain('andaman_nicobar');
    expect(INDIAN_GEOS).toContain('lakshadweep');
    expect(INDIAN_GEOS).toContain('ladakh');
    expect(INDIAN_GEOS).toContain('jammu_kashmir');
    expect(INDIAN_GEOS).toContain('dadra_nagar_haveli_daman_diu');
  });

  it('should have unique entries', () => {
    const uniqueGeos = new Set(INDIAN_GEOS);
    expect(uniqueGeos.size).toBe(INDIAN_GEOS.length);
  });
});

describe('NCCS_CATEGORIES', () => {
  it('should have exactly 9 tiers', () => {
    expect(NCCS_CATEGORIES).toHaveLength(9);
  });

  it('should include all expected tiers', () => {
    expect(NCCS_CATEGORIES).toContain('A1');
    expect(NCCS_CATEGORIES).toContain('A2');
    expect(NCCS_CATEGORIES).toContain('A3');
    expect(NCCS_CATEGORIES).toContain('B1');
    expect(NCCS_CATEGORIES).toContain('B2');
    expect(NCCS_CATEGORIES).toContain('C1');
    expect(NCCS_CATEGORIES).toContain('C2');
    expect(NCCS_CATEGORIES).toContain('D');
    expect(NCCS_CATEGORIES).toContain('E');
  });

  it('should have unique entries', () => {
    const uniqueCategories = new Set(NCCS_CATEGORIES);
    expect(uniqueCategories.size).toBe(NCCS_CATEGORIES.length);
  });
});

describe('SUPPORTED_CATEGORIES', () => {
  it('should be non-empty', () => {
    expect(SUPPORTED_CATEGORIES.length).toBeGreaterThan(0);
  });

  it('should include common categories', () => {
    expect(SUPPORTED_CATEGORIES).toContain('beauty');
    expect(SUPPORTED_CATEGORIES).toContain('automotive');
    expect(SUPPORTED_CATEGORIES).toContain('finance');
    expect(SUPPORTED_CATEGORIES).toContain('consumer_electronics');
  });

  it('should have unique entries', () => {
    const uniqueCategories = new Set(SUPPORTED_CATEGORIES);
    expect(uniqueCategories.size).toBe(SUPPORTED_CATEGORIES.length);
  });
});

describe('PLAN_TIERS', () => {
  it('should have intelligence/operator/orchestrator tiers', () => {
    expect(PLAN_TIERS).toHaveProperty('intelligence');
    expect(PLAN_TIERS).toHaveProperty('operator');
    expect(PLAN_TIERS).toHaveProperty('orchestrator');
  });

  it('should have exactly 3 tiers', () => {
    const tiers = Object.keys(PLAN_TIERS);
    expect(tiers).toHaveLength(3);
  });

  it('should have required properties on each tier', () => {
    for (const tier of Object.values(PLAN_TIERS)) {
      expect(tier).toHaveProperty('name');
      expect(tier).toHaveProperty('priceInr');
      expect(tier).toHaveProperty('sessionCredits');
      expect(tier).toHaveProperty('features');
      expect(Array.isArray(tier.features)).toBe(true);
    }
  });

  it('should have ascending pricing', () => {
    expect(PLAN_TIERS.intelligence.priceInr).toBeLessThan(PLAN_TIERS.operator.priceInr);
    expect(PLAN_TIERS.operator.priceInr).toBeLessThan(PLAN_TIERS.orchestrator.priceInr);
  });
});

describe('Additional Constants', () => {
  it('should export INDIAN_STATES with 29 entries', () => {
    expect(INDIAN_STATES).toHaveLength(29);
  });

  it('should export UNION_TERRITORIES with 8 entries', () => {
    expect(UNION_TERRITORIES).toHaveLength(8);
  });

  it('should export NCCS_CLASSES with 10 entries', () => {
    expect(NCCS_CLASSES).toHaveLength(10);
  });

  it('should export SUPPORTED_FORMATS', () => {
    expect(SUPPORTED_FORMATS.length).toBeGreaterThan(0);
    expect(SUPPORTED_FORMATS).toContain('static_image');
    expect(SUPPORTED_FORMATS).toContain('carousel');
    expect(SUPPORTED_FORMATS).toContain('video_15s');
  });

  it('should export METRO_CITIES', () => {
    expect(METRO_CITIES.length).toBeGreaterThan(0);
    expect(METRO_CITIES).toContain('mumbai');
    expect(METRO_CITIES).toContain('bangalore');
  });

  it('should export TIER2_CITIES', () => {
    expect(TIER2_CITIES.length).toBeGreaterThan(0);
    expect(TIER2_CITIES).toContain('jaipur');
    expect(TIER2_CITIES).toContain('lucknow');
  });
});
