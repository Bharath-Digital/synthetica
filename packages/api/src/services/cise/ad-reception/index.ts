/**
 * Ad Reception Service
 *
 * Exports all ad reception scrapers and analyzers for
 * extracting audience reception signals from YouTube and Reddit.
 */

// YouTube Ad Scraper
export {
  scrapeYouTubeAds,
  generateAdSearchTerms,
  estimateAdQuotaUsage,
  getSignalTypeCounts as getYouTubeSignalTypeCounts,
} from './youtube-ads.js';
export type {
  AdReceptionSignal as YouTubeAdReceptionSignal,
  YouTubeAdScraperConfig,
  YouTubeAdScraperResult,
} from './youtube-ads.js';

// Reddit Ad Scraper
export {
  scrapeRedditAds,
  generateAdSearchQueries,
  getAdDiscussionSubreddits,
  getSignalTypeCounts as getRedditSignalTypeCounts,
  filterByScore,
  groupBySubreddit,
} from './reddit-ads.js';
export type {
  RedditAdSignal,
  RedditAdScraperConfig,
  RedditAdScraperResult,
} from './reddit-ads.js';

// Ad Reception Analyzer
export {
  AdReceptionAnalyzer,
  analyzeAdReception,
  mergeProfiles,
} from './analyzer.js';
export type {
  AdSignal,
  AdReceptionSource,
  FormatPreference,
  TrustSource,
  FatigueSignal,
  CulturalNote,
  AdReceptionProfile,
} from './analyzer.js';
