#!/usr/bin/env node
// Validate the public sponsor directory and build or verify deterministic, unranked JSON bundles.
import assert from "node:assert/strict";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

export const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");

export const SPONSOR_TYPES = new Set([
  "service-provider",
  "civic-nonprofit",
  "economic-development",
  "industry-association",
  "corporate-partner",
  "legal-firm",
  "accounting-firm",
  "cloud-platform",
]);

export const SUPPORT_TYPES = new Set([
  "event-backing",
  "founder-perks",
  "mentorship",
  "program-grants",
  "venue-hosting",
  "ecosystem-ops",
]);

export const REGION_SLUGS = new Set([
  "photon-mountain",
  "space-peak",
  "fusion-canyon",
  "genome-basin",
  "aero-plateau",
  "therma-mesa",
  "elsewhere",
]);

export const AGGREGATORS = new Set([
  "crunchbase.com",
  "pitchbook.com",
  "cbinsights.com",
  "tracxn.com",
  "zoominfo.com",
  "owler.com",
  "apollo.io",
  "rocketreach.co",
  "linkedin.com",
  "wikipedia.org",
]);

export const CRITERIA: Readonly<Record<string, number>> = {
  founder_value: 20,
  program_backing: 20,
  low_pitch_respect: 15,
  grassroots_commitment: 15,
  mentor_access: 10,
  regional_reach: 10,
  reliability: 10,
};

export const KARMA_TIERS = [
  { id: "peak-backer", label: "Peak Backer", min: 4.3, max: 5.0, tone: "positive", publicDefault: true },
  { id: "basecamp-ally", label: "Basecamp Ally", min: 3.6, max: 4.29, tone: "positive", publicDefault: true },
  { id: "trail-partner", label: "Trail Partner", min: 2.8, max: 3.59, tone: "neutral", publicDefault: true },
  { id: "rocky-path", label: "Rocky Path", min: 2.0, max: 2.79, tone: "caution", publicDefault: false },
  { id: "greedy-goblin", label: "Greedy Goblin", min: 1.0, max: 1.99, tone: "caution", publicDefault: false },
] as const;

export type KarmaTier = (typeof KARMA_TIERS)[number];

const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const DIGITS_OR_DASHES = /[0-9\u2013\u2014-]/;
const REQUIRED_SPONSOR_KEYS = new Set([
  "id",
  "name",
  "website",
  "hq_city",
  "region",
  "sponsor_type",
  "support_types",
  "description",
  "sources",
]);
const EDITION_KEYS = new Set(["id", "title", "kind", "published", "summary", "method", "entries"]);

export type YamlScalar = string | number;
export type YamlValue = YamlScalar | YamlValue[] | { [key: string]: YamlValue };

export interface SponsorRecord {
  id: string;
  name: string;
  website: string;
  hq_city: string;
  region: string;
  sponsor_type: string;
  support_types: string[];
  description: string;
  sources: string[];
}

export interface TrackCriterion {
  id: string;
  title?: string;
  weight: number;
}

export interface TracksDoc {
  core_register_ui: boolean;
  keeper: {
    id: string;
    name: string;
    disclosure: string;
  };
  tracks: [
    {
      id: string;
      title: string;
      kind: string;
      window_years: number;
      metric: string;
      currency: string;
      scope_rule: string;
      collection_month: string;
      collection: string;
      verification: string;
      announcement: string;
      raw_contracts_purge_days_after_publish: number;
      ranking: string;
    },
    {
      id: string;
      title: string;
      kind: string;
      rating_scale: { min: number; max: number };
      verification: string[];
      min_public_ratings: number;
      visibility_mode: string;
      recency_decay_half_life_months: number;
      bayesian: { m: number; prior_mean: number };
      criteria: TrackCriterion[];
      tiers: Array<{
        id: string;
        label: string;
        min: number;
        max: number;
        tone: string;
        public_default: boolean;
      }>;
    },
  ];
}

export interface EditionEntry {
  sponsor: string;
  name: string;
}

export interface EditionDoc {
  id: string;
  title: string;
  kind: string;
  published: string;
  summary: string;
  method: string;
  entries: EditionEntry[];
}

export interface ImpactKarmaSeed {
  edition: string;
  status: string;
  min_ratings: number;
  visibility_mode: string;
  entries: unknown[];
}

export interface DecayedRatingSubmission {
  ratings: Record<string, unknown>;
  monthsAgo: number;
}

export function need(condition: boolean, message: string): asserts condition {
  if (!condition) throw new Error(message);
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function scalar(text: string): YamlScalar {
  if (text.startsWith('"')) {
    const value: unknown = JSON.parse(text);
    need(typeof value === "string", "expected quoted string");
    return value;
  }
  if (/^[0-9]+$/.test(text)) {
    return Number.parseInt(text, 10);
  }
  need(SLUG.test(text), `unsupported YAML scalar: ${text}`);
  return text;
}

export function loadYaml(path: string): Record<string, unknown> {
  const raw = readFileSync(path, "utf8").split(/\r?\n/);
  const lines: Array<[number, string]> = [];
  for (let idx = 0; idx < raw.length; idx += 1) {
    const line = raw[idx] ?? "";
    if (!line.trim()) continue;
    const indent = line.length - line.trimStart().length;
    need(
      !line.includes("\t") && indent % 2 === 0 && line === line.trimEnd(),
      `${path}:${idx + 1}: unsupported whitespace`,
    );
    lines.push([indent, line.trim()]);
  }

  function pair(text: string): [string, string] {
    const sep = text.indexOf(":");
    need(sep !== -1, `${path}: invalid YAML mapping`);
    const key = text.slice(0, sep);
    const rest = text.slice(sep + 1);
    need(SLUG.test(key.replaceAll("_", "-")), `${path}: invalid YAML mapping`);
    need(rest === "" || rest.startsWith(" "), `${path}: mapping needs a space`);
    return [key, rest.trim()];
  }

  function block(startIndex: number, level: number): [YamlValue, number] {
    let i = startIndex;
    const first = lines[i];
    need(first !== undefined && first[0] === level, `${path}: invalid indentation`);
    const sequence = first[1].startsWith("- ");
    const listResult: YamlValue[] = [];
    const mapResult: Record<string, YamlValue> = {};

    while (i < lines.length && lines[i]![0] === level) {
      const text = lines[i]![1];
      if (sequence) {
        need(text.startsWith("- "), `${path}: mixed YAML sequence`);
        const item = text.slice(2);
        if (item.startsWith('"')) {
          listResult.push(scalar(item));
          i += 1;
        } else {
          const [key, value] = pair(item);
          need(Boolean(value), `${path}: empty sequence mapping`);
          const row: Record<string, YamlValue> = { [key]: scalar(value) };
          i += 1;
          if (i < lines.length && lines[i]![0] > level) {
            const [more, nextI] = block(i, level + 2);
            i = nextI;
            need(isPlainObject(more) && !(key in more), `${path}: duplicate field`);
            Object.assign(row, more);
          }
          listResult.push(row);
        }
      } else {
        need(!text.startsWith("- "), `${path}: mixed YAML mapping`);
        const [key, value] = pair(text);
        need(!(key in mapResult), `${path}: duplicate field ${key}`);
        i += 1;
        if (value) {
          mapResult[key] = scalar(value);
          need(i >= lines.length || lines[i]![0] <= level, `${path}: unexpected nesting`);
        } else {
          need(i < lines.length, `${path}: empty field ${key}`);
          const [nested, nextI] = block(i, level + 2);
          mapResult[key] = nested;
          i = nextI;
        }
      }
    }
    need(i === lines.length || lines[i]![0] < level, `${path}: invalid indentation`);
    return [sequence ? listResult : mapResult, i];
  }

  need(lines.length > 0, `${path}: empty document`);
  const [parsed, end] = block(0, 0);
  need(end === lines.length, `${path}: trailing YAML content`);
  need(isPlainObject(parsed), `${path}: top-level YAML must be a mapping`);
  return parsed;
}

export function firstPartyHost(url: unknown): string {
  need(typeof url === "string", "source URL must be a string");
  need(!/\s/.test(url) && url.startsWith("https://"), "source must use a plain HTTPS URL");
  const authority = url.slice(8).split(/[/?#]/, 1)[0] ?? "";
  need(
    Boolean(authority) && !authority.includes("@") && !authority.includes(":"),
    "source must use a plain HTTPS URL",
  );
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    throw new Error("source must use a plain HTTPS URL");
  }
  const host = parsed.hostname.toLowerCase().replace(/^www\./, "");
  need(
    parsed.protocol === "https:" &&
      Boolean(host) &&
      parsed.username === "" &&
      parsed.password === "" &&
      parsed.port === "" &&
      parsed.hash === "",
    "source must use a plain HTTPS URL",
  );
  for (const blocked of AGGREGATORS) {
    need(host !== blocked && !host.endsWith(`.${blocked}`), `aggregator source forbidden: ${host}`);
  }
  return host;
}

function assertString(value: unknown, field: string, limit = 220): asserts value is string {
  need(
    typeof value === "string" && value.length > 0 && value.length <= limit && value === value.trim(),
    `invalid ${field}`,
  );
}

function assertStringList(value: unknown, field: string): asserts value is string[] {
  need(Array.isArray(value) && value.length > 0, `${field} must be a nonempty list`);
  for (const item of value) {
    assertString(item, field);
  }
  need(new Set(value).size === value.length, `${field} has duplicates`);
}

export function validateSponsor(record: unknown, filename: string): string {
  need(isPlainObject(record), "sponsor must be a mapping");
  const keys = Object.keys(record);
  for (const req of REQUIRED_SPONSOR_KEYS) {
    need(Object.hasOwn(record, req), `${filename}: missing sponsor field ${req}`);
  }
  for (const key of keys) {
    need(REQUIRED_SPONSOR_KEYS.has(key), `${filename}: unknown sponsor field ${key}`);
  }
  need(
    typeof record.id === "string" && SLUG.test(record.id) && filename === `${record.id}.yaml`,
    `${filename}: id mismatch`,
  );
  assertString(record.name, "name", 120);
  assertString(record.hq_city, "hq_city", 60);
  need(typeof record.region === "string" && REGION_SLUGS.has(record.region), "invalid region");
  need(typeof record.sponsor_type === "string" && SPONSOR_TYPES.has(record.sponsor_type), "invalid sponsor_type");
  assertStringList(record.support_types, "support_types");
  for (const st of record.support_types) {
    need(SUPPORT_TYPES.has(st), "invalid support_type");
  }
  assertString(record.description, "description", 220);
  const description = record.description;
  const periodCount = description.split(".").length - 1;
  need(
    description.endsWith(".") && !DIGITS_OR_DASHES.test(description) && periodCount === 1,
    "description must be one sentence without digits or dashes",
  );

  const host = firstPartyHost(record.website);
  assertStringList(record.sources, "sources");
  need(
    record.sources.every((source) => firstPartyHost(source) === host),
    "sources must be official sponsor domains",
  );
  return host;
}

function toBasisPoints(value: unknown): number {
  need(typeof value === "number" && Number.isFinite(value), "criteria weight must be numeric");
  const bp = Math.round(value * 100);
  need(Math.abs(value * 100 - bp) < 1e-9, "criteria weight precision invalid");
  return bp;
}

export function validateTracks(tracks: unknown): TracksDoc {
  need(isPlainObject(tracks) && Array.isArray(tracks.tracks) && tracks.tracks.length === 2, "two tracks required");
  need(tracks.core_register_ui === true, "core_register_ui must be true");
  need(
    isPlainObject(tracks.keeper) &&
      tracks.keeper.id === "sponsorus" &&
      tracks.keeper.name === "Sponsorus" &&
      typeof tracks.keeper.disclosure === "string" &&
      tracks.keeper.disclosure.includes("Sponsorus is an AI agent run by Colorado Startups"),
    "Sponsorus AI disclosure required",
  );

  const dollars = tracks.tracks[0];
  const karma = tracks.tracks[1];
  need(isPlainObject(dollars) && isPlainObject(karma), "invalid track object");

  need(
    dollars.id === "community-sponsor-dollars" &&
      dollars.kind === "verified" &&
      dollars.window_years === 3 &&
      dollars.metric === "verified_usd_sponsored_into_colorado_startup_community" &&
      dollars.currency === "USD" &&
      typeof dollars.scope_rule === "string" &&
      dollars.scope_rule.includes("raw contracts") &&
      dollars.collection_month === "March" &&
      dollars.collection === "Private D1 form" &&
      typeof dollars.verification === "string" &&
      dollars.verification.includes("Paul") &&
      dollars.announcement === "Early April" &&
      dollars.raw_contracts_purge_days_after_publish === 90,
    "Community Sponsor Dollars policy changed",
  );

  need(
    karma.id === "impact-karma" &&
      karma.kind === "community-rated" &&
      isPlainObject(karma.rating_scale) &&
      Object.keys(karma.rating_scale).length === 2 &&
      karma.rating_scale.min === 1 &&
      karma.rating_scale.max === 5 &&
      karma.min_public_ratings === 5 &&
      karma.visibility_mode === "top-public" &&
      karma.recency_decay_half_life_months === 24 &&
      isPlainObject(karma.bayesian) &&
      Object.keys(karma.bayesian).length === 2 &&
      karma.bayesian.m === 10 &&
      karma.bayesian.prior_mean === 3 &&
      Array.isArray(karma.verification) &&
      karma.verification.length === 2 &&
      karma.verification[0] === "Cloudflare Turnstile" &&
      karma.verification[1] === "One-click email verification",
    "Impact Karma policy changed",
  );

  const criteria = karma.criteria;
  need(Array.isArray(criteria) && criteria.length === Object.keys(CRITERIA).length, "seven criteria required");
  const seenIds = new Set<string>();
  let totalBp = 0;
  for (const item of criteria) {
    need(isPlainObject(item) && typeof item.id === "string" && Object.hasOwn(CRITERIA, item.id), "seven criteria required");
    seenIds.add(item.id);
    const bp = toBasisPoints(item.weight);
    need(bp === CRITERIA[item.id], "criteria weights must total exactly 1.00");
    totalBp += bp;
  }
  need(seenIds.size === Object.keys(CRITERIA).length && totalBp === 100, "criteria weights must total exactly 1.00");

  need(Array.isArray(karma.tiers) && karma.tiers.length === KARMA_TIERS.length, "five karma tiers required");
  for (let i = 0; i < KARMA_TIERS.length; i += 1) {
    const tier = karma.tiers[i];
    const expected = KARMA_TIERS[i]!;
    need(
      isPlainObject(tier) &&
        tier.id === expected.id &&
        tier.label === expected.label &&
        tier.min === expected.min &&
        tier.max === expected.max &&
        tier.public_default === expected.publicDefault,
      "karma tier definition changed",
    );
  }
  return tracks as unknown as TracksDoc;
}

export function recencyDecayWeight(monthsAgo: number, halfLifeMonths = 24): number {
  need(Number.isFinite(monthsAgo) && monthsAgo >= 0, "monthsAgo must be nonnegative");
  need(Number.isFinite(halfLifeMonths) && halfLifeMonths > 0, "halfLifeMonths must be positive");
  return Math.pow(0.5, monthsAgo / halfLifeMonths);
}

export function decayedWeightedMean(
  entries: ReadonlyArray<{ score: number; monthsAgo: number }>,
  halfLifeMonths = 24,
): number | null {
  if (entries.length === 0) return null;
  let weightedSum = 0;
  let totalWeight = 0;
  for (const entry of entries) {
    need(
      typeof entry.score === "number" && Number.isFinite(entry.score) && entry.score >= 1 && entry.score <= 5,
      "rating out of range",
    );
    const weight = recencyDecayWeight(entry.monthsAgo, halfLifeMonths);
    weightedSum += entry.score * weight;
    totalWeight += weight;
  }
  return totalWeight > 0 ? weightedSum / totalWeight : null;
}

export function bayesianScore(rawAvg: number, count: number, m = 10, prior = 3): number {
  need(Number.isFinite(rawAvg) && Number.isInteger(count) && count >= 0, "invalid rating summary");
  need(Number.isInteger(m) && m > 0 && prior >= 1 && prior <= 5, "invalid Bayesian parameters");
  return (count * rawAvg + m * prior) / (count + m);
}

export function tierForScore(score: number): KarmaTier {
  need(Number.isFinite(score) && score >= 1 && score <= 5, "score must be between 1 and 5");
  if (score >= 4.3) return KARMA_TIERS[0];
  if (score >= 3.6) return KARMA_TIERS[1];
  if (score >= 2.8) return KARMA_TIERS[2];
  if (score >= 2.0) return KARMA_TIERS[3];
  return KARMA_TIERS[4];
}

export function isTierPublic(
  tier: KarmaTier,
  ratingsCount: number,
  minPublicRatings = 5,
  mode: "top-public" | "full-public" = "top-public",
): boolean {
  if (!Number.isInteger(ratingsCount) || ratingsCount < minPublicRatings) return false;
  return mode === "full-public" || tier.publicDefault;
}

export function eligibleImpactKarma(
  submissions: readonly DecayedRatingSubmission[],
  tracks: unknown,
): { score: number; tier: KarmaTier } | null {
  const karma = validateTracks(tracks).tracks[1];
  if (submissions.length < karma.min_public_ratings) {
    return null;
  }
  const criterionIds = Object.keys(CRITERIA);
  const weightedEntries: Array<{ score: number; monthsAgo: number }> = [];
  for (const submission of submissions) {
    need(isPlainObject(submission.ratings), "seven ratings required");
    const keys = Object.keys(submission.ratings);
    need(
      keys.length === criterionIds.length && criterionIds.every((id) => Object.hasOwn(submission.ratings, id)),
      "seven ratings required",
    );
    let weightedBp = 0;
    for (const criterion of karma.criteria) {
      const value = submission.ratings[criterion.id];
      need(typeof value === "number" && Number.isFinite(value) && value >= 1 && value <= 5, "rating out of range");
      weightedBp += value * toBasisPoints(criterion.weight);
    }
    weightedEntries.push({ score: weightedBp / 100, monthsAgo: submission.monthsAgo });
  }
  const decayed = decayedWeightedMean(weightedEntries, karma.recency_decay_half_life_months);
  if (decayed === null) return null;
  const smoothed = Math.round(bayesianScore(decayed, submissions.length, karma.bayesian.m, karma.bayesian.prior_mean) * 1000) / 1000;
  const tier = tierForScore(smoothed);
  if (!isTierPublic(tier, submissions.length, karma.min_public_ratings, "top-public")) {
    return null;
  }
  return { score: smoothed, tier };
}

function compareSponsors(a: SponsorRecord, b: SponsorRecord): number {
  const nameA = a.name.toLowerCase();
  const nameB = b.name.toLowerCase();
  if (nameA < nameB) return -1;
  if (nameA > nameB) return 1;
  if (a.id < b.id) return -1;
  if (a.id > b.id) return 1;
  return 0;
}

function isValidIsoDate(text: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(text)) return false;
  const parsed = new Date(`${text}T00:00:00Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().startsWith(text);
}

export function validateEdition(edition: unknown, records: Readonly<Record<string, SponsorRecord>>): void {
  need(isPlainObject(edition), "invalid edition");
  const keys = Object.keys(edition);
  need(keys.length === EDITION_KEYS.size && keys.every((key) => EDITION_KEYS.has(key)), "edition fields changed");
  need(edition.id === "2026-directory" && edition.kind === "honorees", "initial directory must be unranked");
  need(
    typeof edition.published === "string" && edition.published === "2026-12-11" && isValidIsoDate(edition.published),
    "invalid publication date",
  );
  assertString(edition.title, "title", 120);
  assertString(edition.summary, "summary", 400);
  assertString(edition.method, "method", 1200);

  const expected = Object.values(records).sort(compareSponsors);
  need(
    Array.isArray(edition.entries) && edition.entries.length === expected.length,
    "directory must list every sponsor once, alphabetically, without ranks",
  );
  for (let i = 0; i < expected.length; i += 1) {
    const entry = edition.entries[i];
    const target = expected[i]!;
    need(
      isPlainObject(entry) &&
        Object.keys(entry).length === 2 &&
        entry.sponsor === target.id &&
        entry.name === target.name,
      "directory must list every sponsor once, alphabetically, without ranks",
    );
  }
}

export function validateImpactKarmaSeed(seed: unknown): void {
  need(
    isPlainObject(seed) &&
      Object.keys(seed).length === 5 &&
      seed.edition === "2026-directory" &&
      seed.status === "collecting" &&
      seed.min_ratings === 5 &&
      seed.visibility_mode === "top-public" &&
      Array.isArray(seed.entries) &&
      seed.entries.length === 0,
    "initial Impact Karma aggregate must contain no inferred scores",
  );
}

function writeOrCheck(path: string, content: string, checkOnly: boolean): void {
  if (checkOnly) {
    const actual = existsSync(path) ? readFileSync(path, "utf8") : "";
    need(actual === content, `stale artifact: ${path}`);
    return;
  }
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, content, "utf8");
}

function countBy(items: string[]): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const item of items.sort()) {
    counts[item] = (counts[item] ?? 0) + 1;
  }
  return counts;
}

export function build(root: string = ROOT, options: { check?: boolean } = {}): number {
  const sponsorsDir = join(root, "data/sponsors");
  const paths = readdirSync(sponsorsDir)
    .filter((name) => name.endsWith(".yaml"))
    .sort()
    .map((name) => join(sponsorsDir, name));
  need(paths.length >= 12, "at least twelve sponsors required");

  const records: Record<string, SponsorRecord> = {};
  const hosts = new Set<string>();
  for (const filePath of paths) {
    const filename = filePath.slice(sponsorsDir.length + 1);
    const record = loadYaml(filePath);
    const host = validateSponsor(record, filename);
    need(!hosts.has(host), `duplicate sponsor website host: ${host}`);
    hosts.add(host);
    const typed = record as unknown as SponsorRecord;
    records[typed.id] = typed;
  }

  const tracks: unknown = JSON.parse(readFileSync(join(root, "rubric/tracks.json"), "utf8"));
  const validatedTracks = validateTracks(tracks);

  const edition = loadYaml(join(root, "data/editions/2026-directory.yaml"));
  validateEdition(edition, records);
  const typedEdition = edition as unknown as EditionDoc;

  const karmaSeed: unknown = JSON.parse(readFileSync(join(root, "data/impact-karma/2026-seed.json"), "utf8"));
  validateImpactKarmaSeed(karmaSeed);

  const ordered = Object.values(records).sort(compareSponsors);
  const sponsorsBundle = {
    edition: typedEdition.id,
    kind: typedEdition.kind,
    published: typedEdition.published,
    core_register_ui: validatedTracks.core_register_ui,
    disclosure: validatedTracks.keeper.disclosure,
    sponsors: ordered,
  };
  const statsBundle = {
    edition: typedEdition.id,
    sponsor_count: ordered.length,
    regions: countBy(ordered.map((s) => s.region)),
    sponsor_types: countBy(ordered.map((s) => s.sponsor_type)),
  };

  const checkOnly = Boolean(options.check);
  writeOrCheck(join(root, "dist/sponsors.json"), `${JSON.stringify(sponsorsBundle, null, 2)}\n`, checkOnly);
  writeOrCheck(join(root, "dist/stats.json"), `${JSON.stringify(statsBundle, null, 2)}\n`, checkOnly);
  writeOrCheck(join(root, "dist/impact-karma.json"), `${JSON.stringify(karmaSeed, null, 2)}\n`, checkOnly);
  return ordered.length;
}

export function selfTest(): void {
  const cleanDir = mkdtempSync(join(tmpdir(), "sponsor-build-clean-"));
  try {
    mkdirSync(join(cleanDir, "data/sponsors"), { recursive: true });
    mkdirSync(join(cleanDir, "data/editions"), { recursive: true });
    mkdirSync(join(cleanDir, "data/impact-karma"), { recursive: true });
    mkdirSync(join(cleanDir, "rubric"), { recursive: true });

    const sponsors = readdirSync(join(ROOT, "data/sponsors")).filter((n) => n.endsWith(".yaml"));
    for (const file of sponsors) {
      writeFileSync(join(cleanDir, "data/sponsors", file), readFileSync(join(ROOT, "data/sponsors", file)));
    }
    writeFileSync(
      join(cleanDir, "data/editions/2026-directory.yaml"),
      readFileSync(join(ROOT, "data/editions/2026-directory.yaml")),
    );
    writeFileSync(
      join(cleanDir, "data/impact-karma/2026-seed.json"),
      readFileSync(join(ROOT, "data/impact-karma/2026-seed.json")),
    );
    writeFileSync(join(cleanDir, "rubric/tracks.json"), readFileSync(join(ROOT, "rubric/tracks.json")));

    const count = build(cleanDir);
    assert.equal(count, sponsors.length);
    assert.equal(build(cleanDir, { check: true }), sponsors.length);

    writeFileSync(join(cleanDir, "dist/sponsors.json"), "{}\n", "utf8");
    assert.throws(() => build(cleanDir, { check: true }), /stale artifact/);
  } finally {
    rmSync(cleanDir, { recursive: true, force: true });
  }

  assert.throws(() => firstPartyHost("https://www.linkedin.com/company/demo"), /aggregator source forbidden/);
  assert.throws(() => firstPartyHost("http://example.com/"), /plain HTTPS URL/);
  assert.equal(Math.round(recencyDecayWeight(24) * 1000) / 1000, 0.5);
  assert.equal(tierForScore(4.5).id, "peak-backer");
  assert.equal(isTierPublic(tierForScore(2.4), 10, 5, "top-public"), false);
  console.log("validate_and_build.ts --self-test passed.");
}

const isEntrypoint =
  typeof process.argv[1] === "string" && resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isEntrypoint) {
  const args = process.argv.slice(2);
  if (args.includes("--self-test")) {
    selfTest();
  } else {
    const count = build(ROOT, { check: args.includes("--check") });
    console.log(`Validated ${count} sponsors.`);
  }
}
