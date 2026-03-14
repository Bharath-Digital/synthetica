import type {
  FBOrganicPost,
  GeoArbitrageAnalysis,
  GeoArbitrageOpportunity,
  Language,
} from '@synthetica/shared';

const LANGUAGE_ORDER: Language[] = ['hi', 'ta', 'te', 'kn', 'ml', 'bn', 'mr', 'gu', 'en'];

const LANGUAGE_TO_GEO: Record<Language, string> = {
  hi: 'Hindi Belt',
  ta: 'Tamil Nadu',
  te: 'Andhra Pradesh & Telangana',
  kn: 'Karnataka',
  ml: 'Kerala',
  bn: 'West Bengal',
  mr: 'Maharashtra',
  gu: 'Gujarat',
  en: 'Metro India',
};

const BASE_BENCHMARK: Record<Language, number> = {
  hi: 0.18,
  ta: 0.06,
  te: 0.06,
  kn: 0.04,
  ml: 0.04,
  bn: 0.05,
  mr: 0.04,
  gu: 0.03,
  en: 0.50,
};

const CATEGORY_BENCHMARKS: Array<{
  match: RegExp;
  distribution: Partial<Record<Language, number>>;
}> = [
  {
    match: /\b(health|supplement|ayur|wellness|fitness|protein|nutrition)\b/i,
    distribution: { hi: 0.24, ta: 0.07, te: 0.07, mr: 0.06, bn: 0.05, en: 0.37 },
  },
  {
    match: /\b(food|beverage|snack|grocery|restaurant|fmcg|dairy)\b/i,
    distribution: { hi: 0.22, ta: 0.08, te: 0.08, ml: 0.05, bn: 0.07, mr: 0.07, en: 0.31 },
  },
  {
    match: /\b(beauty|fashion|apparel|lifestyle|personal care)\b/i,
    distribution: { hi: 0.23, ta: 0.07, te: 0.07, bn: 0.06, mr: 0.05, en: 0.40 },
  },
  {
    match: /\b(finance|fintech|insurance|bank|saas|software|tech|technology)\b/i,
    distribution: { hi: 0.14, ta: 0.05, te: 0.05, bn: 0.04, mr: 0.04, gu: 0.04, en: 0.60 },
  },
  {
    match: /\b(education|edtech|learning|course|training)\b/i,
    distribution: { hi: 0.26, ta: 0.07, te: 0.07, kn: 0.04, bn: 0.06, mr: 0.05, en: 0.35 },
  },
];

const LANGUAGE_PATTERNS: Record<Language, RegExp[]> = {
  hi: [
    /[\u0900-\u097f]/gu,
    /\b(hai|hain|kya|nahi|kyun|kaise|apna|sabse|zaroor|bahut)\b/gi,
  ],
  ta: [
    /[\u0b80-\u0bff]/gu,
    /\b(vanakkam|ungal|enga|romba|supera|unga|seri)\b/gi,
  ],
  te: [
    /[\u0c00-\u0c7f]/gu,
    /\b(mee|mana|chaala|bagundi|andi|inka|ippudu)\b/gi,
  ],
  kn: [
    /[\u0c80-\u0cff]/gu,
    /\b(nimma|chennagide|beku|illi|yen|madbeku|namma)\b/gi,
  ],
  ml: [
    /[\u0d00-\u0d7f]/gu,
    /\b(nammal|entha|alle|sugham|valare|pakshe|ivide)\b/gi,
  ],
  bn: [
    /[\u0980-\u09ff]/gu,
    /\b(onek|khub|bhalo|apni|tomar|ekdom|shob)\b/gi,
  ],
  mr: [
    /[\u0900-\u097f]/gu,
    /\b(ahe|nahi|tumcha|aplya|majha|khup|nakki|karaycha)\b/gi,
    /\b(आहे|नाही|तुमचा|आपल्या|माझा|खूप|नक्की)\b/gu,
  ],
  gu: [
    /[\u0a80-\u0aff]/gu,
    /\b(majama|tamne|shu|saras|khub|aaje|ketlu)\b/gi,
  ],
  en: [
    /\b([a-z]{3,})\b/gi,
  ],
};

function roundShare(value: number): number {
  return Number(value.toFixed(4));
}

function getBenchmark(category: string | null | undefined): Record<Language, number> {
  const normalizedCategory = category?.trim() || '';
  const override = CATEGORY_BENCHMARKS.find((candidate) => candidate.match.test(normalizedCategory));
  const merged = { ...BASE_BENCHMARK, ...(override?.distribution ?? {}) };
  const total = Object.values(merged).reduce((sum, value) => sum + value, 0);

  return Object.fromEntries(
    Object.entries(merged).map(([language, value]) => [language, roundShare(value / total)])
  ) as Record<Language, number>;
}

function countMatches(text: string, patterns: RegExp[]): number {
  return patterns.reduce((sum, pattern) => sum + [...text.matchAll(pattern)].length, 0);
}

function buildSourceText(post: Pick<FBOrganicPost, 'caption'>, pageName?: string | null): {
  sourceText: string | null;
  textSource: GeoArbitrageAnalysis['textSource'];
} {
  const caption = post.caption?.trim() || '';
  const normalizedPageName = pageName?.trim() || '';

  if (caption && normalizedPageName) {
    return {
      sourceText: `${caption}\n${normalizedPageName}`,
      textSource: 'caption_and_page',
    };
  }

  if (caption) {
    return {
      sourceText: caption,
      textSource: 'caption_proxy',
    };
  }

  if (normalizedPageName) {
    return {
      sourceText: normalizedPageName,
      textSource: 'page_only',
    };
  }

  return {
    sourceText: null,
    textSource: 'insufficient_text',
  };
}

function detectLanguageShares(text: string | null): Partial<Record<Language, number>> {
  if (!text) {
    return {};
  }

  const counts = Object.fromEntries(
    LANGUAGE_ORDER.map((language) => [language, countMatches(text, LANGUAGE_PATTERNS[language])])
  ) as Record<Language, number>;

  const devanagariCount = counts.hi + counts.mr;
  if (devanagariCount > 0) {
    const hiLexicalBias = countMatches(text, LANGUAGE_PATTERNS.hi.slice(1));
    const mrLexicalBias = countMatches(text, LANGUAGE_PATTERNS.mr.slice(1));
    if (hiLexicalBias > mrLexicalBias) {
      counts.hi += Math.max(1, Math.floor(devanagariCount * 0.1));
    } else if (mrLexicalBias > hiLexicalBias) {
      counts.mr += Math.max(1, Math.floor(devanagariCount * 0.1));
    }
  }

  const total = Object.values(counts).reduce((sum, value) => sum + value, 0);
  if (total === 0) {
    return {};
  }

  return Object.fromEntries(
    LANGUAGE_ORDER.filter((language) => counts[language] > 0).map((language) => [
      language,
      roundShare(counts[language] / total),
    ])
  ) as Partial<Record<Language, number>>;
}

function getDominantLanguage(detectedLanguages: Partial<Record<Language, number>>): {
  dominantLanguage: Language | null;
  dominantLanguageShare: number;
} {
  let dominantLanguage: Language | null = null;
  let dominantLanguageShare = 0;

  for (const language of LANGUAGE_ORDER) {
    const share = detectedLanguages[language] ?? 0;
    if (share > dominantLanguageShare) {
      dominantLanguage = language;
      dominantLanguageShare = share;
    }
  }

  return {
    dominantLanguage,
    dominantLanguageShare: roundShare(dominantLanguageShare),
  };
}

function buildOpportunities(
  detectedLanguages: Partial<Record<Language, number>>,
  benchmarkLanguages: Record<Language, number>,
  post: Pick<FBOrganicPost, 'likesCount' | 'commentsCount' | 'sharesCount' | 'viralScore'>
): GeoArbitrageOpportunity[] {
  const engagementStrength = Math.min(
    1.4,
    Math.max(0.7, Math.log10(post.likesCount + post.commentsCount * 2 + post.sharesCount * 3 + 10))
  );
  const viralStrength = Math.min(1.3, 1 + post.viralScore / 100);

  return LANGUAGE_ORDER
    .map((language) => {
      const benchmarkShare = benchmarkLanguages[language] ?? 0;
      const detectedShare = detectedLanguages[language] ?? 0;
      const gapShare = Math.max(0, benchmarkShare - detectedShare);
      const opportunityScore = gapShare === 0
        ? 0
        : Number((gapShare * 100 * engagementStrength * viralStrength).toFixed(1));

      return {
        language,
        geo: LANGUAGE_TO_GEO[language],
        benchmarkShare: roundShare(benchmarkShare),
        detectedShare: roundShare(detectedShare),
        gapShare: roundShare(gapShare),
        opportunityScore,
        reason:
          detectedShare > 0
            ? `${language.toUpperCase()} is under-indexing versus the category baseline.`
            : `${language.toUpperCase()} demand is missing entirely in the current conversation mix.`,
      } satisfies GeoArbitrageOpportunity;
    })
    .filter((opportunity) => opportunity.gapShare >= 0.03 && opportunity.opportunityScore >= 4)
    .sort((left, right) => right.opportunityScore - left.opportunityScore)
    .slice(0, 4);
}

export function analyzeGeoArbitrage(args: {
  post: Pick<FBOrganicPost, 'caption' | 'likesCount' | 'commentsCount' | 'sharesCount' | 'viralScore'>;
  pageCategory?: string | null;
  pageName?: string | null;
}): GeoArbitrageAnalysis {
  const { sourceText, textSource } = buildSourceText(args.post, args.pageName);
  const benchmarkLanguages = getBenchmark(args.pageCategory);
  const detectedLanguages = detectLanguageShares(sourceText);
  const { dominantLanguage, dominantLanguageShare } = getDominantLanguage(detectedLanguages);
  const opportunities =
    textSource === 'insufficient_text'
      ? []
      : buildOpportunities(detectedLanguages, benchmarkLanguages, args.post);
  const topOpportunity = opportunities[0] ?? null;

  return {
    category: args.pageCategory?.trim() || null,
    textSource,
    sourceText,
    dominantLanguage,
    dominantLanguageShare,
    detectedLanguages,
    benchmarkLanguages,
    opportunities,
    flagged: Boolean(topOpportunity && topOpportunity.opportunityScore >= 8),
    topLanguage: topOpportunity?.language ?? null,
    topGeo: topOpportunity?.geo ?? null,
    topOpportunityScore: topOpportunity?.opportunityScore ?? null,
    analyzedAt: new Date().toISOString(),
  };
}
