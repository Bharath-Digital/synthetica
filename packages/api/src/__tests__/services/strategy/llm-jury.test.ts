import { describe, it, expect, vi } from 'vitest';
import { LLMJury, createLLMJury } from '../../../services/strategy/llm-jury.js';
import type { PersonaConfig, CISEPackData } from '@synthetica/shared';
import type { TAFPCell } from '../../../services/strategy/matrix-builder.js';

function createMockCell(): TAFPCell {
  return {
    id: 'cell_test_123',
    theme: {
      id: 'theme_1',
      name: 'Value for Money',
      liftPotential: 0.75,
      fatigueRisk: 0.2,
      relevanceScore: 0.8,
    },
    angle: {
      id: 'angle_1',
      name: 'Budget-Friendly Quality',
      hook: 'Why pay more when you can get the best?',
      tone: 'confident',
      noveltyScore: 0.7,
    },
    format: {
      type: 'video_15s',
      trustScore: 0.8,
      fatigueRisk: 0.25,
      estimatedCPM: 120,
    },
    persona: {
      id: 'persona_1',
      name: 'Young Professional',
    },
  } as unknown as TAFPCell;
}

function createMockPersona(): PersonaConfig {
  return {
    id: 'persona_1',
    category: 'consumer_electronics',
    geo: 'mumbai',
    personaJson: {
      name: 'Rahul Sharma',
      age: 28,
      gender: 'male',
      location: 'Mumbai',
      occupation: 'Software Engineer',
      income: '12-18 LPA',
      nccs: 'A2',
      psychographics: {
        values: ['quality', 'innovation', 'value'],
        interests: ['technology', 'gaming', 'travel'],
        painPoints: ['high prices', 'poor service', 'outdated features'],
        mediaConsumption: ['YouTube', 'Instagram', 'tech blogs'],
      },
      buyingBehavior: {
        triggers: ['new product launch', 'discounts', 'peer recommendations'],
        barriers: ['high price', 'lack of reviews', 'poor warranty'],
        decisionFactors: ['brand reputation', 'features', 'price'],
        preferredChannels: ['online', 'retail stores'],
      },
    },
    demographicSource: 'HCES_2024',
    accuracyTier: 'validated',
    calibrationScore: 0.85,
  };
}

function createMockPackData(): CISEPackData {
  return {
    painPoints: [
      { text: 'Battery drains fast', frequency: 15, sentiment: -0.7, sources: ['reddit', 'amazon'] },
      { text: 'Heating issues', frequency: 12, sentiment: -0.6, sources: ['youtube'] },
    ],
    desires: [
      { text: 'Long battery life', frequency: 20, sentiment: 0.8, sources: ['reddit'] },
      { text: 'Fast charging', frequency: 18, sentiment: 0.7, sources: ['flipkart'] },
    ],
    objections: [
      { text: 'Too expensive', frequency: 10, sentiment: -0.5, sources: ['reddit'] },
    ],
    triggers: [
      { text: 'Festival season', frequency: 8, sentiment: 0.6, sources: ['social'] },
    ],
    languagePatterns: [
      { pattern: 'paisa vasool', examples: ['Yeh phone paisa vasool hai'], context: 'value expression' },
    ],
    competitors: [
      { name: 'Samsung', sentiment: 0.5, mentions: 25, strengths: ['brand'], weaknesses: ['price'] },
    ],
  };
}

describe('LLMJury', () => {
  describe('consensus calculation', () => {
    it('should calculate weighted average correctly', () => {
      const jury = new LLMJury({
        stage1Models: [
          { provider: 'openai', model: 'gpt-4o-mini', weight: 0.4 },
          { provider: 'anthropic', model: 'claude-3-5-haiku-20241022', weight: 0.6 },
        ],
      });

      const scores = [
        { provider: 'openai', model: 'gpt-4o-mini', score: 80, reasoning: 'Good' },
        { provider: 'anthropic', model: 'claude-3-5-haiku-20241022', score: 70, reasoning: 'Decent' },
      ];

      const consensus = jury['calculateConsensus'](scores);

      expect(consensus).toBeCloseTo(74, 0);
    });

    it('should handle equal weights', () => {
      const jury = new LLMJury({
        stage1Models: [
          { provider: 'openai', model: 'gpt-4o-mini', weight: 0.5 },
          { provider: 'anthropic', model: 'claude-3-5-haiku-20241022', weight: 0.5 },
        ],
      });

      const scores = [
        { provider: 'openai', model: 'gpt-4o-mini', score: 60, reasoning: 'OK' },
        { provider: 'anthropic', model: 'claude-3-5-haiku-20241022', score: 80, reasoning: 'Good' },
      ];

      const consensus = jury['calculateConsensus'](scores);

      expect(consensus).toBe(70);
    });

    it('should return 50 for empty scores', () => {
      const jury = new LLMJury();
      const consensus = jury['calculateConsensus']([]);

      expect(consensus).toBe(50);
    });

    it('should handle single model score', () => {
      const jury = new LLMJury({
        stage1Models: [
          { provider: 'openai', model: 'gpt-4o-mini', weight: 1.0 },
        ],
      });

      const scores = [
        { provider: 'openai', model: 'gpt-4o-mini', score: 75, reasoning: 'Test' },
      ];

      const consensus = jury['calculateConsensus'](scores);

      expect(consensus).toBe(75);
    });

    it('should handle three models with different weights', () => {
      const jury = new LLMJury({
        stage1Models: [
          { provider: 'openai', model: 'gpt-4o-mini', weight: 0.35 },
          { provider: 'anthropic', model: 'claude-3-5-haiku-20241022', weight: 0.35 },
          { provider: 'google', model: 'gemini-2.0-flash', weight: 0.30 },
        ],
      });

      const scores = [
        { provider: 'openai', model: 'gpt-4o-mini', score: 80, reasoning: 'A' },
        { provider: 'anthropic', model: 'claude-3-5-haiku-20241022', score: 70, reasoning: 'B' },
        { provider: 'google', model: 'gemini-2.0-flash', score: 60, reasoning: 'C' },
      ];

      const consensus = jury['calculateConsensus'](scores);
      const expected = (80 * 0.35 + 70 * 0.35 + 60 * 0.30) / (0.35 + 0.35 + 0.30);

      expect(consensus).toBeCloseTo(expected, 1);
    });
  });

  describe('disagreement detection (>20 point spread)', () => {
    it('should detect disagreement when spread > 20', () => {
      const jury = new LLMJury({ disagreementThreshold: 20 });

      const scores = [
        { provider: 'openai', model: 'gpt-4o-mini', score: 85, reasoning: 'Great' },
        { provider: 'anthropic', model: 'claude-3-5-haiku-20241022', score: 60, reasoning: 'Average' },
      ];

      const hasDisagreement = jury['hasDisagreement'](scores);

      expect(hasDisagreement).toBe(true);
    });

    it('should not detect disagreement when spread <= 20', () => {
      const jury = new LLMJury({ disagreementThreshold: 20 });

      const scores = [
        { provider: 'openai', model: 'gpt-4o-mini', score: 75, reasoning: 'Good' },
        { provider: 'anthropic', model: 'claude-3-5-haiku-20241022', score: 65, reasoning: 'Decent' },
      ];

      const hasDisagreement = jury['hasDisagreement'](scores);

      expect(hasDisagreement).toBe(false);
    });

    it('should detect disagreement in any pair of models', () => {
      const jury = new LLMJury({ disagreementThreshold: 20 });

      const scores = [
        { provider: 'openai', model: 'gpt-4o-mini', score: 70, reasoning: 'A' },
        { provider: 'anthropic', model: 'claude-3-5-haiku-20241022', score: 72, reasoning: 'B' },
        { provider: 'google', model: 'gemini-2.0-flash', score: 45, reasoning: 'C' },
      ];

      const hasDisagreement = jury['hasDisagreement'](scores);

      expect(hasDisagreement).toBe(true);
    });

    it('should handle single score (no disagreement possible)', () => {
      const jury = new LLMJury({ disagreementThreshold: 20 });

      const scores = [
        { provider: 'openai', model: 'gpt-4o-mini', score: 80, reasoning: 'Only one' },
      ];

      const hasDisagreement = jury['hasDisagreement'](scores);

      expect(hasDisagreement).toBe(false);
    });

    it('should respect custom disagreement threshold', () => {
      const strictJury = new LLMJury({ disagreementThreshold: 10 });
      const lenientJury = new LLMJury({ disagreementThreshold: 30 });

      const scores = [
        { provider: 'openai', model: 'gpt-4o-mini', score: 70, reasoning: 'A' },
        { provider: 'anthropic', model: 'claude-3-5-haiku-20241022', score: 55, reasoning: 'B' },
      ];

      expect(strictJury['hasDisagreement'](scores)).toBe(true);
      expect(lenientJury['hasDisagreement'](scores)).toBe(false);
    });
  });

  describe('cost calculation', () => {
    it('should calculate cost for stage 1 models', () => {
      const jury = new LLMJury();
      const cost = jury['calculateCost'](jury['config'].stage1Models);

      expect(cost).toBeGreaterThan(0);
      expect(cost).toBeLessThan(1);
    });

    it('should calculate higher cost for stage 2 models', () => {
      const jury = new LLMJury();
      const stage1Cost = jury['calculateCost'](jury['config'].stage1Models);
      const stage2Cost = jury['calculateCost'](jury['config'].stage2Models);

      expect(stage2Cost).toBeGreaterThan(stage1Cost);
    });

    it('should accumulate total cost', () => {
      const jury = new LLMJury();

      expect(jury.getTotalCost()).toBe(0);

      jury['totalCost'] = 0.05;
      expect(jury.getTotalCost()).toBe(0.05);
    });

    it('should reset cost tracking', () => {
      const jury = new LLMJury();
      jury['totalCost'] = 0.1;

      jury.resetCost();

      expect(jury.getTotalCost()).toBe(0);
    });

    it('should estimate tokens per evaluation', () => {
      const jury = new LLMJury();
      const models = [
        { provider: 'openai' as const, model: 'gpt-4o-mini', weight: 1.0 },
      ];

      const cost = jury['calculateCost'](models);

      expect(cost).toBe(0.00015 * 1.5);
    });
  });

  describe('response parsing', () => {
    it('should parse valid JSON response', () => {
      const jury = new LLMJury();

      const content = '{"score": 75, "reasoning": "Good concept"}';
      const result = jury['parseResponse'](content);

      expect(result.score).toBe(75);
      expect(result.reasoning).toBe('Good concept');
    });

    it('should parse JSON in markdown code blocks', () => {
      const jury = new LLMJury();

      const content = '```json\n{"score": 80, "reasoning": "Excellent"}\n```';
      const result = jury['parseResponse'](content);

      expect(result.score).toBe(80);
      expect(result.reasoning).toBe('Excellent');
    });

    it('should clamp scores to 0-100 range', () => {
      const jury = new LLMJury();

      const overContent = '{"score": 150, "reasoning": "Too high"}';
      const underContent = '{"score": -10, "reasoning": "Too low"}';

      expect(jury['parseResponse'](overContent).score).toBe(100);
      expect(jury['parseResponse'](underContent).score).toBe(0);
    });

    it('should return default values for invalid JSON', () => {
      const jury = new LLMJury();

      const content = 'This is not valid JSON';
      const result = jury['parseResponse'](content);

      expect(result.score).toBe(50);
      expect(result.reasoning).toBe('Failed to parse response');
    });

    it('should handle missing fields', () => {
      const jury = new LLMJury();

      const content = '{"score": 65}';
      const result = jury['parseResponse'](content);

      expect(result.score).toBe(65);
      expect(result.reasoning).toBe('');
    });
  });

  describe('configuration', () => {
    it('should use default configuration', () => {
      const jury = new LLMJury();

      expect(jury['config'].stage1Models.length).toBe(3);
      expect(jury['config'].stage2Models.length).toBe(3);
      expect(jury['config'].escalationThreshold).toBe(0.4);
      expect(jury['config'].disagreementThreshold).toBe(20);
    });

    it('should allow partial configuration override', () => {
      const jury = new LLMJury({
        escalationThreshold: 0.3,
        openaiApiKey: 'test-key',
      });

      expect(jury['config'].escalationThreshold).toBe(0.3);
      expect(jury['config'].openaiApiKey).toBe('test-key');
      expect(jury['config'].stage1Models.length).toBe(3);
    });

    it('should update configuration via configure method', () => {
      const jury = new LLMJury();

      jury.configure({ disagreementThreshold: 15 });

      expect(jury['config'].disagreementThreshold).toBe(15);
    });

    it('should return this from configure for chaining', () => {
      const jury = new LLMJury();

      const result = jury.configure({ escalationThreshold: 0.5 });

      expect(result).toBe(jury);
    });

    it('createLLMJury helper should work', () => {
      const jury = createLLMJury({ disagreementThreshold: 25 });

      expect(jury).toBeInstanceOf(LLMJury);
      expect(jury['config'].disagreementThreshold).toBe(25);
    });
  });

  describe('mocked API calls', () => {
    it('should not make real API calls in tests', async () => {
      const jury = new LLMJury();

      const mockFetch = vi.fn().mockRejectedValue(new Error('Should not reach network'));
      global.fetch = mockFetch;

      await expect(async () => {
        await jury['callOpenAI']('test prompt', 'gpt-4o-mini');
      }).rejects.toThrow('OPENAI_API_KEY not configured');

      expect(mockFetch).not.toHaveBeenCalled();
    });

    it('should throw error when API key is missing for OpenAI', async () => {
      const jury = new LLMJury();

      await expect(async () => {
        await jury['callOpenAI']('test', 'gpt-4o-mini');
      }).rejects.toThrow('OPENAI_API_KEY not configured');
    });

    it('should throw error when API key is missing for Anthropic', async () => {
      const jury = new LLMJury();

      await expect(async () => {
        await jury['callAnthropic']('test', 'claude-3-5-haiku-20241022');
      }).rejects.toThrow('ANTHROPIC_API_KEY not configured');
    });

    it('should throw error when API key is missing for Google', async () => {
      const jury = new LLMJury();

      await expect(async () => {
        await jury['callGoogle']('test', 'gemini-2.0-flash');
      }).rejects.toThrow('GOOGLE_API_KEY not configured');
    });

    it('should handle unknown provider', async () => {
      const jury = new LLMJury();

      await expect(async () => {
        await jury['callLLM']('test', { provider: 'unknown' as any, model: 'test', weight: 1 });
      }).rejects.toThrow('Unknown provider: unknown');
    });
  });
});
