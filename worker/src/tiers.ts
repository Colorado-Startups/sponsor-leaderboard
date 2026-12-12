// Sponsor Leaderboard Impact Karma tier rubric, Bayesian shrinkage, and 24-month recency decay.

export const RATING_MIN_PUBLIC = 5;
export const BAYESIAN_SHRINKAGE_M = 10;
export const BAYESIAN_PRIOR_MEAN = 3.0;
export const DECAY_HALF_LIFE_MONTHS = 24;
export const DEFAULT_VISIBILITY_MODE = "top-public" as const;

export type VisibilityMode = "top-public" | "full-public";

export interface KarmaTier {
  readonly id: string;
  readonly label: string;
  readonly min: number;
  readonly max: number;
  readonly tone: "positive" | "neutral" | "caution";
  readonly publicDefault: boolean;
}

export const RATING_TIERS: readonly KarmaTier[] = [
  { id: "peak-backer", label: "Peak Backer", min: 4.3, max: 5.0, tone: "positive", publicDefault: true },
  { id: "basecamp-ally", label: "Basecamp Ally", min: 3.6, max: 4.29, tone: "positive", publicDefault: true },
  { id: "trail-partner", label: "Trail Partner", min: 2.8, max: 3.59, tone: "neutral", publicDefault: true },
  { id: "rocky-path", label: "Rocky Path", min: 2.0, max: 2.79, tone: "caution", publicDefault: false },
  { id: "greedy-goblin", label: "Greedy Goblin", min: 1.0, max: 1.99, tone: "caution", publicDefault: false },
];

export function tierForScore(score: number): KarmaTier {
  if (!Number.isFinite(score) || score < 1 || score > 5) {
    throw new Error("score must be between 1 and 5");
  }
  if (score >= 4.3) return RATING_TIERS[0]!;
  if (score >= 3.6) return RATING_TIERS[1]!;
  if (score >= 2.8) return RATING_TIERS[2]!;
  if (score >= 2.0) return RATING_TIERS[3]!;
  return RATING_TIERS[4]!;
}

export function recencyDecayWeight(monthsAgo: number, halfLifeMonths = DECAY_HALF_LIFE_MONTHS): number {
  if (!Number.isFinite(monthsAgo) || monthsAgo < 0) throw new Error("monthsAgo must be nonnegative");
  if (!Number.isFinite(halfLifeMonths) || halfLifeMonths <= 0) throw new Error("halfLifeMonths must be positive");
  return Math.pow(0.5, monthsAgo / halfLifeMonths);
}

export function isTierPublic(
  tier: KarmaTier,
  ratingsCount: number,
  mode: VisibilityMode = DEFAULT_VISIBILITY_MODE,
): boolean {
  if (!Number.isInteger(ratingsCount) || ratingsCount < RATING_MIN_PUBLIC) return false;
  return mode === "full-public" || tier.publicDefault;
}
