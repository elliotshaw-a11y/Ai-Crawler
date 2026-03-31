import { BrandMention } from './types';

const CONTEXT_CHARS = 120;

/**
 * Scans an AI response for occurrences of each tracked brand.
 * Uses word-boundary matching so "Moz" won't match inside "Mozilla".
 */
export function analyzeBrandMentions(
  response: string,
  brands: string[]
): BrandMention[] {
  const mentions: BrandMention[] = [];
  const responseLength = response.length;

  for (const brand of brands) {
    // Escape regex special chars in the brand name
    const escaped = brand.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    // Negative lookbehind/lookahead keeps the match isolated from adjacent word chars
    const regex = new RegExp(`(?<![A-Za-z0-9])${escaped}(?![A-Za-z0-9])`, 'gi');

    const positions: number[] = [];
    const contexts: string[] = [];

    let match: RegExpExecArray | null;
    while ((match = regex.exec(response)) !== null) {
      positions.push(match.index);

      const start = Math.max(0, match.index - CONTEXT_CHARS);
      const end = Math.min(responseLength, match.index + brand.length + CONTEXT_CHARS);
      const snippet =
        (start > 0 ? '…' : '') +
        response.slice(start, end) +
        (end < responseLength ? '…' : '');
      contexts.push(snippet);
    }

    if (positions.length > 0) {
      const firstMentionPosition =
        responseLength > 0
          ? Math.round((positions[0] / responseLength) * 100)
          : 0;

      mentions.push({
        brand,
        count: positions.length,
        firstMentionPosition,
        contexts,
      });
    }
  }

  return mentions;
}

/**
 * Returns a simple visibility score (0–100) for a single query result.
 * Combines whether the brand was mentioned and how early it appeared.
 *
 * Score = 100 − firstMentionPosition  (100 = mentioned first, 0 = not mentioned)
 */
export function visibilityScore(
  mentionedBrands: string[],
  brand: string,
  brandMentions: BrandMention[]
): number {
  if (!mentionedBrands.includes(brand)) return 0;
  const mention = brandMentions.find((m) => m.brand === brand);
  if (!mention) return 0;
  return 100 - mention.firstMentionPosition;
}
