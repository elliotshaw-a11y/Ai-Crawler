import { TrackingRun, Report, BrandStats, QueryResult } from './types';

/**
 * Aggregates one or more tracking runs into a Share of Voice / Visibility report.
 */
export function generateReport(runs: TrackingRun[]): Report {
  if (runs.length === 0) {
    throw new Error('No tracking runs found to generate a report from.');
  }

  const allResults: QueryResult[] = runs.flatMap((r) => r.results);
  const sortedTimestamps = runs.map((r) => r.timestamp).sort();

  // Collect unique brands, platforms, topics across all runs
  const allBrands = new Set<string>();
  const allPlatforms = new Set<string>();
  const allTopics = new Set<string>();

  for (const run of runs) {
    run.config.brands.forEach((b) => allBrands.add(b));
    for (const result of run.results) {
      allPlatforms.add(result.platform);
      allTopics.add(result.topic);
    }
  }

  // Tally total mentions per brand across all results
  const totalMentionsByBrand: Record<string, number> = {};
  for (const brand of allBrands) totalMentionsByBrand[brand] = 0;

  for (const result of allResults) {
    for (const mention of result.brandMentions) {
      totalMentionsByBrand[mention.brand] =
        (totalMentionsByBrand[mention.brand] ?? 0) + mention.count;
    }
  }

  const grandTotal = Object.values(totalMentionsByBrand).reduce(
    (sum, n) => sum + n,
    0
  );

  const brandStats: BrandStats[] = [];

  for (const brand of allBrands) {
    const queriesWithBrand = allResults.filter((r) =>
      r.mentionedBrands.includes(brand)
    );
    const totalMentions = totalMentionsByBrand[brand] ?? 0;

    const visibilityRate =
      allResults.length > 0
        ? Math.round((queriesWithBrand.length / allResults.length) * 100)
        : 0;

    const shareOfVoice =
      grandTotal > 0
        ? Math.round((totalMentions / grandTotal) * 1000) / 10 // 1 decimal place
        : 0;

    // Average normalised first-mention position across queries where brand appeared
    const positions = allResults
      .flatMap((r) => r.brandMentions.filter((m) => m.brand === brand))
      .map((m) => m.firstMentionPosition);

    const avgFirstPosition =
      positions.length > 0
        ? Math.round(
            positions.reduce((sum, p) => sum + p, 0) / positions.length
          )
        : -1;

    // --- Platform breakdown ---
    const platformBreakdown: BrandStats['platformBreakdown'] = {};
    for (const platform of allPlatforms) {
      const pResults = allResults.filter((r) => r.platform === platform);
      const pMentions = pResults.reduce(
        (sum, r) =>
          sum + (r.brandMentions.find((m) => m.brand === brand)?.count ?? 0),
        0
      );
      const pWithBrand = pResults.filter((r) =>
        r.mentionedBrands.includes(brand)
      ).length;

      platformBreakdown[platform] = {
        mentions: pMentions,
        queries: pResults.length,
        visibilityRate:
          pResults.length > 0
            ? Math.round((pWithBrand / pResults.length) * 100)
            : 0,
      };
    }

    // --- Topic breakdown ---
    const topicBreakdown: BrandStats['topicBreakdown'] = {};
    for (const topic of allTopics) {
      const tResults = allResults.filter((r) => r.topic === topic);
      const tMentions = tResults.reduce(
        (sum, r) =>
          sum + (r.brandMentions.find((m) => m.brand === brand)?.count ?? 0),
        0
      );
      const tWithBrand = tResults.filter((r) =>
        r.mentionedBrands.includes(brand)
      ).length;

      topicBreakdown[topic] = {
        mentions: tMentions,
        queries: tResults.length,
        visibilityRate:
          tResults.length > 0
            ? Math.round((tWithBrand / tResults.length) * 100)
            : 0,
      };
    }

    brandStats.push({
      brand,
      totalMentions,
      queriesWithMention: queriesWithBrand.length,
      totalQueries: allResults.length,
      visibilityRate,
      shareOfVoice,
      avgFirstPosition,
      platformBreakdown,
      topicBreakdown,
    });
  }

  // Sort by Share of Voice (highest first)
  brandStats.sort((a, b) => b.shareOfVoice - a.shareOfVoice);

  return {
    generatedAt: new Date().toISOString(),
    period: {
      from: sortedTimestamps[0],
      to: sortedTimestamps[sortedTimestamps.length - 1],
    },
    runsAnalyzed: runs.length,
    totalQueries: allResults.length,
    platforms: Array.from(allPlatforms),
    topics: Array.from(allTopics),
    brands: brandStats,
  };
}
