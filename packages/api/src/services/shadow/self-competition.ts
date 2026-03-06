/**
 * Self-Competition Detector for Shadow Mode
 *
 * Detects when new creative cells may compete with existing brand campaigns,
 * identifying audience overlap that could lead to self-cannibalization.
 */

/**
 * Brand campaign data for overlap analysis
 */
export interface BrandCampaign {
  /** Unique ad identifier */
  adId: string;
  /** Campaign theme/messaging angle */
  theme: string;
  /** Target audience description */
  audience: string;
  /** Advertising platform */
  platform: string;
  /** Whether campaign is currently active */
  isActive: boolean;
}

/**
 * New creative cell to check for competition
 */
export interface NewCell {
  /** Cell identifier */
  cellId: string;
  /** Creative theme */
  theme: string;
  /** Target persona description */
  targetPersona: string;
}

/**
 * Competition risk level
 */
export type RiskLevel = 'high' | 'medium' | 'low';

/**
 * Self-competition detection result
 */
export interface CompetitionResult {
  /** Cell ID that may compete */
  cellId: string;
  /** Existing ad ID it competes with */
  existingAdId: string;
  /** Overlap score (0-1) */
  overlapScore: number;
  /** Risk level based on overlap */
  risk: RiskLevel;
  /** Recommendation for handling */
  recommendation: string;
}

/**
 * Theme keywords for similarity detection
 */
const THEME_KEYWORD_GROUPS: Record<string, string[]> = {
  health: ['health', 'wellness', 'fitness', 'nutrition', 'vitality', 'energy', 'immunity'],
  beauty: ['beauty', 'skin', 'glow', 'radiant', 'youthful', 'anti-aging', 'natural'],
  value: ['affordable', 'value', 'savings', 'budget', 'economical', 'cheap', 'discount'],
  premium: ['premium', 'luxury', 'exclusive', 'elite', 'sophisticated', 'high-end'],
  family: ['family', 'kids', 'children', 'parents', 'household', 'home'],
  professional: ['professional', 'career', 'business', 'corporate', 'work', 'office'],
  trust: ['trust', 'reliable', 'proven', 'certified', 'authentic', 'genuine'],
  innovation: ['innovative', 'new', 'breakthrough', 'advanced', 'cutting-edge', 'modern'],
};

/**
 * Audience segment keywords
 */
const AUDIENCE_SEGMENT_KEYWORDS: Record<string, string[]> = {
  youth: ['youth', 'young', 'gen-z', 'millennial', '18-24', '25-34', 'college', 'student'],
  middleAge: ['35-44', '45-54', 'middle-aged', 'established', 'mature'],
  senior: ['senior', '55+', '60+', 'elderly', 'retired', 'older'],
  male: ['male', 'men', 'man', 'masculine', 'father', 'husband'],
  female: ['female', 'women', 'woman', 'feminine', 'mother', 'wife'],
  urban: ['urban', 'metro', 'city', 'metropolitan', 'tier-1', 'tier-2'],
  rural: ['rural', 'village', 'tier-3', 'small-town'],
  affluent: ['affluent', 'high-income', 'wealthy', 'nccs-a', 'premium'],
  massMarket: ['mass-market', 'budget', 'value-conscious', 'nccs-b', 'nccs-c'],
};

/**
 * Detects self-competition between new creative cells and existing campaigns
 */
export class SelfCompetitionDetector {
  /**
   * Detect potential self-competition between new cells and existing campaigns
   *
   * @param brandCampaigns - Array of existing brand campaigns
   * @param newCells - Array of new creative cells to evaluate
   * @returns Array of competition results for overlapping cells
   */
  detect(
    brandCampaigns: BrandCampaign[],
    newCells: NewCell[]
  ): CompetitionResult[] {
    const results: CompetitionResult[] = [];

    // Only consider active campaigns for competition
    const activeCampaigns = brandCampaigns.filter((c) => c.isActive);

    for (const cell of newCells) {
      for (const campaign of activeCampaigns) {
        const overlapScore = this.calculateOverlap(cell, campaign);

        // Only report if there's meaningful overlap
        if (overlapScore > 0.2) {
          const risk = this.determineRisk(overlapScore);
          const recommendation = this.generateRecommendation(
            cell,
            campaign,
            overlapScore,
            risk
          );

          results.push({
            cellId: cell.cellId,
            existingAdId: campaign.adId,
            overlapScore,
            risk,
            recommendation,
          });
        }
      }
    }

    // Sort by overlap score descending
    return results.sort((a, b) => b.overlapScore - a.overlapScore);
  }

  /**
   * Calculate overlap score between a cell and campaign
   *
   * Overlap = theme similarity * audience similarity
   */
  private calculateOverlap(cell: NewCell, campaign: BrandCampaign): number {
    const themeSimilarity = this.calculateThemeSimilarity(
      cell.theme,
      campaign.theme
    );

    const audienceSimilarity = this.calculateAudienceSimilarity(
      cell.targetPersona,
      campaign.audience
    );

    // Weighted combination: theme matters more for direct competition
    return themeSimilarity * 0.6 + audienceSimilarity * 0.4;
  }

  /**
   * Calculate theme similarity between two strings
   */
  private calculateThemeSimilarity(theme1: string, theme2: string): number {
    const lower1 = theme1.toLowerCase();
    const lower2 = theme2.toLowerCase();

    // Direct match
    if (lower1 === lower2) {
      return 1.0;
    }

    // Check for word overlap
    const words1 = new Set(lower1.split(/\s+/));
    const words2 = new Set(lower2.split(/\s+/));

    let matchingWords = 0;
    for (const word of words1) {
      if (words2.has(word)) {
        matchingWords++;
      }
    }

    const directOverlap = matchingWords / Math.max(words1.size, words2.size);

    // Check for semantic similarity via keyword groups
    const groups1 = this.findThemeGroups(lower1);
    const groups2 = this.findThemeGroups(lower2);

    let groupOverlap = 0;
    for (const group of groups1) {
      if (groups2.has(group)) {
        groupOverlap += 0.3; // Each matching group adds 0.3
      }
    }

    return Math.min(1, directOverlap * 0.7 + Math.min(groupOverlap, 0.6));
  }

  /**
   * Find theme groups that match the given text
   */
  private findThemeGroups(text: string): Set<string> {
    const groups = new Set<string>();

    for (const [groupName, keywords] of Object.entries(THEME_KEYWORD_GROUPS)) {
      for (const keyword of keywords) {
        if (text.includes(keyword)) {
          groups.add(groupName);
          break;
        }
      }
    }

    return groups;
  }

  /**
   * Calculate audience similarity between two descriptions
   */
  private calculateAudienceSimilarity(
    audience1: string,
    audience2: string
  ): number {
    const lower1 = audience1.toLowerCase();
    const lower2 = audience2.toLowerCase();

    // Direct match
    if (lower1 === lower2) {
      return 1.0;
    }

    // Check for segment overlap
    const segments1 = this.findAudienceSegments(lower1);
    const segments2 = this.findAudienceSegments(lower2);

    if (segments1.size === 0 || segments2.size === 0) {
      // Fall back to word overlap
      return this.calculateWordOverlap(lower1, lower2);
    }

    let matchingSegments = 0;
    for (const segment of segments1) {
      if (segments2.has(segment)) {
        matchingSegments++;
      }
    }

    // Check for conflicting segments (e.g., male vs female)
    const hasConflict = this.hasAudienceConflict(segments1, segments2);
    if (hasConflict) {
      return 0.1; // Minimal overlap for conflicting audiences
    }

    return matchingSegments / Math.max(segments1.size, segments2.size);
  }

  /**
   * Find audience segments in text
   */
  private findAudienceSegments(text: string): Set<string> {
    const segments = new Set<string>();

    for (const [segmentName, keywords] of Object.entries(
      AUDIENCE_SEGMENT_KEYWORDS
    )) {
      for (const keyword of keywords) {
        if (text.includes(keyword)) {
          segments.add(segmentName);
          break;
        }
      }
    }

    return segments;
  }

  /**
   * Check for conflicting audience segments
   */
  private hasAudienceConflict(
    segments1: Set<string>,
    segments2: Set<string>
  ): boolean {
    const conflictPairs: [string, string][] = [
      ['male', 'female'],
      ['youth', 'senior'],
      ['urban', 'rural'],
      ['affluent', 'massMarket'],
    ];

    for (const [a, b] of conflictPairs) {
      if (
        (segments1.has(a) && segments2.has(b)) ||
        (segments1.has(b) && segments2.has(a))
      ) {
        return true;
      }
    }

    return false;
  }

  /**
   * Calculate simple word overlap
   */
  private calculateWordOverlap(text1: string, text2: string): number {
    const words1 = new Set(text1.split(/\s+/).filter((w) => w.length > 2));
    const words2 = new Set(text2.split(/\s+/).filter((w) => w.length > 2));

    let matching = 0;
    for (const word of words1) {
      if (words2.has(word)) {
        matching++;
      }
    }

    return matching / Math.max(words1.size, words2.size, 1);
  }

  /**
   * Determine risk level based on overlap score
   *
   * - High: >70% overlap
   * - Medium: 40-70% overlap
   * - Low: <40% overlap
   */
  private determineRisk(overlapScore: number): RiskLevel {
    if (overlapScore > 0.7) {
      return 'high';
    }
    if (overlapScore >= 0.4) {
      return 'medium';
    }
    return 'low';
  }

  /**
   * Generate recommendation based on competition analysis
   */
  private generateRecommendation(
    cell: NewCell,
    campaign: BrandCampaign,
    overlapScore: number,
    risk: RiskLevel
  ): string {
    const overlapPercent = Math.round(overlapScore * 100);

    switch (risk) {
      case 'high':
        return (
          `High risk (${overlapPercent}% overlap): Cell "${cell.cellId}" directly competes with active ad "${campaign.adId}". ` +
          `Consider pausing the existing campaign before launching, or differentiate messaging significantly. ` +
          `Running both may split audience attention and increase CPM.`
        );

      case 'medium':
        return (
          `Medium risk (${overlapPercent}% overlap): Cell "${cell.cellId}" has moderate overlap with ad "${campaign.adId}". ` +
          `Consider adjusting targeting parameters to reduce audience overlap, or schedule campaigns ` +
          `for different times. Monitor frequency caps closely.`
        );

      case 'low':
        return (
          `Low risk (${overlapPercent}% overlap): Cell "${cell.cellId}" has limited overlap with ad "${campaign.adId}". ` +
          `Generally safe to run concurrently. Monitor performance metrics for any unexpected competition effects.`
        );
    }
  }

  /**
   * Get a summary of competition risks for a set of cells
   */
  getSummary(results: CompetitionResult[]): {
    highRiskCount: number;
    mediumRiskCount: number;
    lowRiskCount: number;
    affectedCells: string[];
    maxOverlap: number;
  } {
    const highRisk = results.filter((r) => r.risk === 'high');
    const mediumRisk = results.filter((r) => r.risk === 'medium');
    const lowRisk = results.filter((r) => r.risk === 'low');

    const affectedCells = [...new Set(results.map((r) => r.cellId))];
    const maxOverlap = results.length > 0 ? (results[0]?.overlapScore ?? 0) : 0;

    return {
      highRiskCount: highRisk.length,
      mediumRiskCount: mediumRisk.length,
      lowRiskCount: lowRisk.length,
      affectedCells,
      maxOverlap,
    };
  }
}
