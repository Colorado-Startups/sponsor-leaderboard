// Sponsor Leaderboard Impact Karma tier rubric, Bayesian shrinkage, and 24-month recency decay.

export const RATING_MIN_PUBLIC = 5;
export const BAYESIAN_SHRINKAGE_M = 10;
export const BAYESIAN_PRIOR_MEAN = 3.0;
export const DECAY_HALF_LIFE_MONTHS = 24;
export const DEFAULT_VISIBILITY_MODE: VisibilityMode = "full-public";

export type VisibilityMode = "top-public" | "full-public";

export interface KarmaTier {
  readonly id: string;
  readonly label: string;
  readonly mascot: "titan" | "dwarf" | "gnome" | "gremlin" | "goblin";
  readonly min: number;
  readonly max: number;
  readonly tone: "positive" | "neutral" | "caution";
  readonly publicDefault: boolean;
}

export const KARMA_TIERS: readonly KarmaTier[] = [
  { id: "peak-backer", label: "Patron Titan", mascot: "titan", min: 4.3, max: 5.0, tone: "positive", publicDefault: true },
  { id: "basecamp-ally", label: "Perks Dwarf", mascot: "dwarf", min: 3.6, max: 4.29, tone: "positive", publicDefault: true },
  { id: "trail-partner", label: "Event Gnome", mascot: "gnome", min: 2.8, max: 3.59, tone: "neutral", publicDefault: true },
  { id: "rocky-path", label: "Banner Gremlin", mascot: "gremlin", min: 2.0, max: 2.79, tone: "caution", publicDefault: false },
  { id: "greedy-goblin", label: "Spam Goblin", mascot: "goblin", min: 1.0, max: 1.99, tone: "caution", publicDefault: false },
];

export const RATING_TIERS = KARMA_TIERS;

export function tierForScore(score: number): KarmaTier {
  if (!Number.isFinite(score) || score < 1 || score > 5) {
    throw new Error("score must be between 1 and 5");
  }
  if (score >= 4.3) return KARMA_TIERS[0]!;
  if (score >= 3.6) return KARMA_TIERS[1]!;
  if (score >= 2.8) return KARMA_TIERS[2]!;
  if (score >= 2.0) return KARMA_TIERS[3]!;
  return KARMA_TIERS[4]!;
}

export function recencyDecayWeight(monthsAgo: number, halfLifeMonths = DECAY_HALF_LIFE_MONTHS): number {
  if (!Number.isFinite(monthsAgo) || monthsAgo < 0) throw new Error("monthsAgo must be nonnegative");
  if (!Number.isFinite(halfLifeMonths) || halfLifeMonths <= 0) throw new Error("halfLifeMonths must be positive");
  return Math.pow(0.5, monthsAgo / halfLifeMonths);
}

export function decayedWeightedMean(
  entries: ReadonlyArray<{ score: number; monthsAgo: number }>,
  halfLifeMonths = DECAY_HALF_LIFE_MONTHS,
): number | null {
  if (entries.length === 0) return null;
  let weightedSum = 0;
  let totalWeight = 0;
  for (const entry of entries) {
    if (!Number.isFinite(entry.score) || entry.score < 1 || entry.score > 5) {
      throw new Error("rating out of range");
    }
    const weight = recencyDecayWeight(entry.monthsAgo, halfLifeMonths);
    weightedSum += entry.score * weight;
    totalWeight += weight;
  }
  return totalWeight > 0 ? weightedSum / totalWeight : null;
}

export function bayesianScore(
  rawAvg: number,
  count: number,
  m = BAYESIAN_SHRINKAGE_M,
  prior = BAYESIAN_PRIOR_MEAN,
): number {
  if (!Number.isFinite(rawAvg) || !Number.isInteger(count) || count < 0) {
    throw new Error("invalid rating summary");
  }
  if (!Number.isInteger(m) || m <= 0 || prior < 1 || prior > 5) {
    throw new Error("invalid Bayesian parameters");
  }
  return (count * rawAvg + m * prior) / (count + m);
}

export function isTierPublic(
  tier: KarmaTier,
  ratingsCount: number,
  mode: VisibilityMode = DEFAULT_VISIBILITY_MODE,
  minPublicRatings = RATING_MIN_PUBLIC,
): boolean {
  if (!Number.isInteger(ratingsCount) || ratingsCount < minPublicRatings) return false;
  return mode === "full-public" || tier.publicDefault;
}
