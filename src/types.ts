export interface TrackerConfig {
  /** Brands to track — include your brand and all competitors */
  brands: string[];
  /** Topics/questions to send to AI platforms */
  topics: string[];
  /** Which AI platforms to query */
  platforms: Array<'claude' | 'openai'>;
  /** How many times to repeat each topic query (for statistical averaging) */
  queriesPerTopic?: number;
  /** Milliseconds to wait between API calls (avoids rate limits) */
  delayBetweenQueriesMs?: number;
  /** Human-readable description of this tracking config */
  description?: string;
}

export interface BrandMention {
  brand: string;
  /** Total number of times the brand was mentioned in this response */
  count: number;
  /**
   * Normalised position of the FIRST mention in the response (0–100).
   * 0 = mentioned right at the start, 100 = mentioned at the very end.
   * Lower is better — earlier mentions carry more weight.
   */
  firstMentionPosition: number;
  /** Short text snippets surrounding each mention for context */
  contexts: string[];
}

export interface QueryResult {
  id: string;
  platform: string;
  topic: string;
  prompt: string;
  response: string;
  responseLength: number;
  brandMentions: BrandMention[];
  /** Flat list of brand names that appear in this response */
  mentionedBrands: string[];
  /** Sum of all individual brand mention counts */
  totalBrandMentions: number;
  timestamp: string;
  runId: string;
}

export interface RunSummary {
  totalQueries: number;
  successfulQueries: number;
  failedQueries: number;
  platformBreakdown: Record<string, number>;
  topicCount: number;
  brandMentionTotals: Record<string, number>;
}

export interface TrackingRun {
  id: string;
  timestamp: string;
  config: TrackerConfig;
  results: QueryResult[];
  summary: RunSummary;
}

export interface BrandStats {
  brand: string;
  /** Raw count of mentions across all queries in the analysed period */
  totalMentions: number;
  /** Number of queries in which this brand appeared at least once */
  queriesWithMention: number;
  /** Total queries in the analysed period */
  totalQueries: number;
  /**
   * AI Visibility Rate — percentage of queries where the brand was mentioned.
   * Formula: (queriesWithMention / totalQueries) × 100
   */
  visibilityRate: number;
  /**
   * Share of Voice — this brand's mentions as a percentage of ALL tracked
   * brand mentions combined.
   * Formula: (totalMentions / sumOfAllBrandMentions) × 100
   */
  shareOfVoice: number;
  /**
   * Average normalised position of the first mention (0–100).
   * -1 means the brand was never mentioned.
   */
  avgFirstPosition: number;
  platformBreakdown: Record<
    string,
    { mentions: number; queries: number; visibilityRate: number }
  >;
  topicBreakdown: Record<
    string,
    { mentions: number; queries: number; visibilityRate: number }
  >;
}

export interface Report {
  generatedAt: string;
  period: { from: string; to: string };
  runsAnalyzed: number;
  totalQueries: number;
  platforms: string[];
  topics: string[];
  /** Brands sorted by Share of Voice (highest first) */
  brands: BrandStats[];
}
