#!/usr/bin/env node
// Unit tests for Sponsor Leaderboard directory, Past-Year Verified Amount Sponsored ($) rubric, and Impact Karma scoring.
import assert from "node:assert/strict";
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";

import { writeOrCheckWiki } from "./generate_wiki.ts";
import {
  AGGREGATORS,
  bayesianScore,
  build,
  CRITERIA,
  decayedWeightedMean,
  eligibleImpactKarma,
  firstPartyHost,
  isTierPublic,
  loadYaml,
  recencyDecayWeight,
  REGION_SLUGS,
  ROOT,
  tierForScore,
  validateEdition,
  validateSponsor,
  validateTracks,
  type SponsorRecord,
} from "./validate_and_build.ts";

const sampleRecord = loadYaml(join(ROOT, "data/sponsors/boulder-chamber.yaml"));
const tracksDoc = JSON.parse(readFileSync(join(ROOT, "rubric/tracks.json"), "utf8")) as Record<string, unknown>;

function clone<T>(value: T): T {
  return structuredClone(value);
}

test("sponsor catalog build and schema validation (14+ verified sponsors)", () => {
  const count = build(ROOT, { check: true });
  assert.ok(count >= 14, `expected at least 14 sponsors, got ${count}`);
  assert.equal(validateSponsor(sampleRecord, "boulder-chamber.yaml"), "boulderchamber.com");

  const badCases: Array<[string, unknown]> = [
    ["sponsor_type", "unknown"],
    ["support_types", ["cash-kickback"]],
    ["description", "Sponsored 3 events."],
    ["description", "No trailing period"],
  ];
  for (const [field, bad] of badCases) {
    const record = clone(sampleRecord);
    record[field] = bad;
    assert.throws(() => validateSponsor(record, "boulder-chamber.yaml"), Error, field);
  }
});

test("locked region slugs cover all 6 corridors plus elsewhere", () => {
  const expected = new Set([
    "photon-mountain",
    "fluxon-ridge",
    "plasma-prairie",
    "neuron-basin",
    "graviton-upland",
    "therma-mesa",
    "zeolite-plateau",
    "elsewhere",
  ]);
  assert.deepEqual(REGION_SLUGS, expected);
  for (const slug of [...expected].sort()) {
    const record = clone(sampleRecord);
    record.region = slug;
    assert.equal(validateSponsor(record, "boulder-chamber.yaml"), "boulderchamber.com");
  }
  for (const bad of ["front-range", "", ["photon-mountain"]]) {
    const record = clone(sampleRecord);
    record.region = bad;
    assert.throws(() => validateSponsor(record, "boulder-chamber.yaml"), Error);
  }
});

test("aggregators forbidden and first-party HTTPS domain enforced", () => {
  for (const host of AGGREGATORS) {
    const record = clone(sampleRecord);
    record.sources = [`https://www.${host}/org/boulder-chamber`];
    assert.throws(() => validateSponsor(record, "boulder-chamber.yaml"), Error, host);
  }
  const wrongDomain = clone(sampleRecord);
  wrongDomain.sources = ["https://other-sponsor.invalid/"];
  assert.throws(() => validateSponsor(wrongDomain, "boulder-chamber.yaml"), Error);
  assert.throws(() => firstPartyHost("http://boulderchamber.com/"), Error);
});

test("duplicate sponsor website host is rejected", () => {
  const folder = mkdtempSync(join(tmpdir(), "sponsor-dup-"));
  try {
    cpSync(join(ROOT, "data"), join(folder, "data"), { recursive: true });
    cpSync(join(ROOT, "rubric"), join(folder, "rubric"), { recursive: true });
    const targetPath = join(folder, "data/sponsors/bowtie.yaml");
    const updated = readFileSync(targetPath, "utf8").replaceAll(
      "https://bowtie.co/",
      "https://boulderchamber.com/sponsors",
    );
    writeFileSync(targetPath, updated, "utf8");
    assert.throws(() => build(folder, { check: true }), /duplicate sponsor website host/);
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
});

test("dual-pillar rubric: past-year March->April Amount Sponsored + 7-criteria Impact Karma", () => {
  const validated = validateTracks(tracksDoc);
  assert.equal(validated.core_register_ui, true);
  assert.equal(validated.tracks[0].window_years, 1);
  assert.equal(validated.tracks[0].collection_month, "March");
  assert.equal(validated.tracks[0].announcement, "Early April");
  assert.equal(validated.tracks[0].raw_contracts_purge_days_after_publish, 90);

  const weightsSum = Object.values(CRITERIA).reduce((acc, bp) => acc + bp, 0);
  assert.equal(weightsSum, 100);
  assert.equal(validated.tracks[1].min_public_ratings, 5);
  assert.equal(validated.tracks[1].visibility_mode, "full-public");
  assert.equal(validated.tracks[1].recency_decay_half_life_months, 24);
  assert.equal(validated.tracks[1].bayesian.m, 10);
  assert.equal(validated.tracks[1].bayesian.prior_mean, 3);
});

test("Impact Karma Bayesian shrinkage (C=3.0, m=10), 24m recency decay, and N>=5 full-public gating", () => {
  assert.equal(recencyDecayWeight(0), 1);
  assert.equal(recencyDecayWeight(24), 0.5);
  assert.equal(recencyDecayWeight(48), 0.25);

  const decayed = decayedWeightedMean([
    { score: 5, monthsAgo: 0 },
    { score: 3, monthsAgo: 24 },
  ]);
  assert.ok(decayed !== null);
  assert.equal(Math.round(decayed * 1000) / 1000, 4.333);

  assert.equal(bayesianScore(5, 10, 10, 3), 4);
  assert.equal(tierForScore(4.6).id, "peak-backer");
  assert.equal(tierForScore(3.9).id, "basecamp-ally");
  assert.equal(tierForScore(3.1).id, "trail-partner");
  assert.equal(tierForScore(2.4).id, "rocky-path");
  assert.equal(tierForScore(1.5).id, "greedy-goblin");

  assert.equal(isTierPublic(tierForScore(4.6), 4, "top-public", 5), false);
  assert.equal(isTierPublic(tierForScore(4.6), 5, "top-public", 5), true);
  assert.equal(isTierPublic(tierForScore(2.4), 10, "top-public", 5), false);
  assert.equal(isTierPublic(tierForScore(2.4), 10, "full-public", 5), true);

  const highRating = {
    founder_value: 5,
    program_backing: 5,
    low_pitch_respect: 5,
    grassroots_commitment: 5,
    mentor_access: 5,
    regional_reach: 5,
    reliability: 5,
  };
  assert.equal(
    eligibleImpactKarma(
      Array.from({ length: 4 }, () => ({ ratings: highRating, monthsAgo: 0 })),
      tracksDoc,
    ),
    null,
  );
  const eligible = eligibleImpactKarma(
    Array.from({ length: 5 }, () => ({ ratings: highRating, monthsAgo: 0 })),
    tracksDoc,
  );
  assert.ok(eligible !== null);
  assert.equal(eligible.score, 3.667);
  assert.equal(eligible.tier.id, "basecamp-ally");

  const lowRating = {
    founder_value: 1,
    program_backing: 1,
    low_pitch_respect: 1,
    grassroots_commitment: 1,
    mentor_access: 1,
    regional_reach: 1,
    reliability: 1,
  };
  const lowEligible = eligibleImpactKarma(
    Array.from({ length: 10 }, () => ({ ratings: lowRating, monthsAgo: 0 })),
    tracksDoc,
  );
  assert.ok(lowEligible !== null);
  assert.equal(lowEligible.score, 2);
  assert.equal(lowEligible.tier.id, "rocky-path");
});

test("directory edition must stay alphabetical and unranked", () => {
  const edition = loadYaml(join(ROOT, "data/editions/2026-directory.yaml"));
  const bundle = JSON.parse(readFileSync(join(ROOT, "dist/sponsors.json"), "utf8")) as {
    sponsors: SponsorRecord[];
  };
  const byId = Object.fromEntries(bundle.sponsors.map((s) => [s.id, s]));
  validateEdition(edition, byId);

  const badEdition = clone(edition);
  (badEdition.entries as Array<Record<string, unknown>>).reverse();
  assert.throws(() => validateEdition(badEdition, byId), /alphabetically/);
});

type ConfigScalar = string | number | boolean;
type ConfigValue = ConfigScalar | ConfigValue[] | { [key: string]: ConfigValue };

function parseConfigScalar(raw: string): ConfigScalar {
  if (raw.startsWith('"')) {
    const parsed: unknown = JSON.parse(raw);
    assert.equal(typeof parsed, "string");
    return parsed as string;
  }
  if (raw === "true") return true;
  if (raw === "false") return false;
  if (/^[0-9]+(?:\.[0-9]+)?$/.test(raw)) return Number(raw);
  return raw;
}

function parseConfigYaml(filePath: string): Record<string, ConfigValue> {
  const lines = readFileSync(filePath, "utf8")
    .split(/\r?\n/)
    .filter((line) => line.trim().length > 0 && !line.trimStart().startsWith("#"))
    .map((line) => [line.length - line.trimStart().length, line.trim()] as const);

  function parseBlock(start: number, indent: number): [ConfigValue, number] {
    let idx = start;
    const isSeq = lines[idx]?.[1].startsWith("- ") ?? false;
    const listOut: ConfigValue[] = [];
    const mapOut: Record<string, ConfigValue> = {};

    while (idx < lines.length && lines[idx]![0] === indent) {
      const text = lines[idx]![1];
      if (isSeq) {
        assert.ok(text.startsWith("- "), `expected sequence item at line ${idx + 1}`);
        const rest = text.slice(2);
        const sep = rest.indexOf(":");
        assert.ok(sep > 0, `expected mapping in sequence at line ${idx + 1}`);
        const key = rest.slice(0, sep).trim();
        const val = rest.slice(sep + 1).trim();
        const row: Record<string, ConfigValue> = { [key]: parseConfigScalar(val) };
        idx += 1;
        if (idx < lines.length && lines[idx]![0] > indent) {
          const [nested, nextIdx] = parseBlock(idx, lines[idx]![0]);
          assert.ok(nested !== null && typeof nested === "object" && !Array.isArray(nested));
          Object.assign(row, nested);
          idx = nextIdx;
        }
        listOut.push(row);
      } else {
        const sep = text.indexOf(":");
        assert.ok(sep > 0, `expected key:value at line ${idx + 1}`);
        const key = text.slice(0, sep).trim();
        const val = text.slice(sep + 1).trim();
        idx += 1;
        if (val.length > 0) {
          mapOut[key] = parseConfigScalar(val);
        } else {
          const [nested, nextIdx] = parseBlock(idx, lines[idx]![0]);
          mapOut[key] = nested;
          idx = nextIdx;
        }
      }
    }
    return [isSeq ? listOut : mapOut, idx];
  }

  const [parsed, end] = parseBlock(0, 0);
  assert.equal(end, lines.length);
  assert.ok(parsed !== null && typeof parsed === "object" && !Array.isArray(parsed));
  return parsed as Record<string, ConfigValue>;
}

test("product.lock, bump.yml, and leaderboard.config.yaml match rubric and upstream pin", () => {
  const lock = JSON.parse(readFileSync(join(ROOT, "product.lock"), "utf8")) as {
    upstream: string;
    ref: string;
    commit: string;
    updatedAt: string;
  };
  assert.equal(lock.upstream, "Colorado-Startups/leaderbeard");
  assert.equal(lock.ref, "main");
  assert.match(lock.commit, /^[0-9a-f]{40}$/);
  assert.ok(!Number.isNaN(Date.parse(lock.updatedAt)), "updatedAt must parse as ISO date");
  assert.ok(lock.updatedAt.endsWith("Z"), "updatedAt must be UTC ISO-8601");

  const bump = readFileSync(join(ROOT, ".github/workflows/bump.yml"), "utf8");
  assert.ok(bump.includes("Colorado-Startups/leaderbeard"));
  assert.ok(bump.includes("contents: read"));
  assert.ok(bump.includes("timeout-minutes: 10"));

  const config = parseConfigYaml(join(ROOT, "leaderboard.config.yaml"));
  const tracks = validateTracks(tracksDoc);
  assert.equal(config.schemaVersion, 1);
  assert.equal(config.slug, "sponsors");
  assert.equal(config.topic, "sponsors");
  assert.equal(config.communityName, "Colorado Sponsor Leaderboard");
  assert.equal(config.siteUrl, "https://coloradostartups.org/sponsors/");
  assert.equal(config.keeperName, tracks.keeper.name);
  assert.equal(config.coreRegisterOnly, tracks.core_register_ui);

  const proof = config.proof as Record<string, ConfigValue>;
  assert.equal(proof.unit, "usd");
  assert.equal(tracks.tracks[0].currency, "USD");
  assert.ok(String(proof.metricName).includes("Past-Year Verified Amount Sponsored"));
  assert.ok(String(proof.metricName).includes("$"));
  assert.equal(proof.rollingYears, tracks.tracks[0].window_years);
  assert.equal(proof.intakeMonth, tracks.tracks[0].collection_month);
  assert.equal(proof.revealMonth, "April");
  assert.ok(tracks.tracks[0].announcement.includes("April"));
  assert.equal(proof.rawPurgeDays, tracks.tracks[0].raw_contracts_purge_days_after_publish);

  const karma = config.karma as Record<string, ConfigValue>;
  assert.equal(karma.priorMean, tracks.tracks[1].bayesian.prior_mean);
  assert.equal(karma.bayesianM, tracks.tracks[1].bayesian.m);
  assert.equal(karma.halfLifeMonths, tracks.tracks[1].recency_decay_half_life_months);
  assert.equal(karma.minPublicRatings, tracks.tracks[1].min_public_ratings);
  assert.equal(karma.visibilityMode, tracks.tracks[1].visibility_mode);

  const configCriteria = karma.criteria as Array<{ id: string; label: string; weight: number }>;
  assert.equal(configCriteria.length, 7);
  assert.deepEqual(
    configCriteria.map((c) => ({
      id: c.id,
      title: c.label,
      bps: Math.round(c.weight * 100),
    })),
    tracks.tracks[1].criteria.map((c) => ({
      id: c.id,
      title: c.title ?? "",
      bps: Math.round(c.weight * 100),
    })),
  );
  const weightSumBps = configCriteria.reduce((acc, c) => acc + Math.round(c.weight * 100), 0);
  assert.equal(weightSumBps, 100);
  for (const c of configCriteria) {
    assert.equal(Math.round(c.weight * 100), CRITERIA[c.id]);
  }
});

test("optional additive geo fields (address, lat, lon, geo_source) parse and validate", () => {
  const folder = mkdtempSync(join(tmpdir(), "sponsor-geo-"));
  try {
    const yamlPath = join(folder, "geo.yaml");
    writeFileSync(
      yamlPath,
      [
        'id: example-sponsor',
        'name: "Example Sponsor"',
        'website: "https://example.com/"',
        'hq_city: "Boulder"',
        'region: photon-mountain',
        'sponsor_type: civic-nonprofit',
        'support_types:',
        '  - "ecosystem-ops"',
        'description: "Supports Boulder startups and community programs across the corridor."',
        'sources:',
        '  - "https://example.com/"',
        'address: "100 Example St, Boulder, CO 80302"',
        'lat: 40.0218',
        'lon: -105.2633',
        'geo_source: "https://example.com/contact/"',
        "",
      ].join("\n"),
      "utf8",
    );
    const loaded = loadYaml(yamlPath);
    assert.equal(loaded.lat, 40.0218);
    assert.equal(loaded.lon, -105.2633);
    assert.equal(validateSponsor(loaded, "example-sponsor.yaml"), "example.com");

    const badLat = clone(loaded);
    badLat.lat = 95;
    assert.throws(() => validateSponsor(badLat, "example-sponsor.yaml"), /invalid lat/);

    const badLon = clone(loaded);
    badLon.lon = -190;
    assert.throws(() => validateSponsor(badLon, "example-sponsor.yaml"), /invalid lon/);

    const badAddr = clone(loaded);
    badAddr.address = "";
    assert.throws(() => validateSponsor(badAddr, "example-sponsor.yaml"), /invalid address/);

    const unpaired = clone(loaded);
    delete unpaired.lon;
    assert.throws(() => validateSponsor(unpaired, "example-sponsor.yaml"), /lat and lon must appear together/);

    const httpSource = clone(loaded);
    httpSource.geo_source = "http://example.com/contact/";
    assert.throws(() => validateSponsor(httpSource, "example-sponsor.yaml"), /plain HTTPS URL/);

    const publicGeo = clone(loaded);
    publicGeo.geo_source = "https://www.sec.gov/Archives/edgar/data/7536/000000753625000035/arw-20250627.htm";
    assert.equal(validateSponsor(publicGeo, "example-sponsor.yaml"), "example.com");

    const offDomain = clone(loaded);
    offDomain.geo_source = "https://other-sponsor.invalid/contact/";
    assert.throws(() => validateSponsor(offDomain, "example-sponsor.yaml"), /geo_source must be an official sponsor or public record/);
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
});

test("wiki files exist, stay synced with generator, and carry Sponsorus disclosure", () => {
  assert.deepEqual(writeOrCheckWiki(ROOT, true), []);

  const lock = JSON.parse(readFileSync(join(ROOT, "product.lock"), "utf8")) as { commit: string };
  const shortCommit = lock.commit.slice(0, 7);
  const disclosure =
    "Sponsorus is a Hero Agent run by Colorado Startups. It is read-only, powered by AI, can make mistakes, and answers only from Colorado Sponsor Leaderboard data.";

  for (const name of ["Home.md", "_Sidebar.md", "Dual-Pillar-Scoring.md", "Sponsorus-MCP.md"]) {
    const filePath = join(ROOT, "docs", "wiki", name);
    assert.doesNotThrow(() => readFileSync(filePath, "utf8"), `missing wiki file: ${name}`);
    const content = readFileSync(filePath, "utf8");
    if (name !== "_Sidebar.md") {
      assert.ok(content.includes(disclosure), name);
    }
    assert.ok(!/3-year|3-yr/i.test(content), `stale 3-year wording in ${name}`);
    assert.ok(!/[\u2013\u2014]/.test(content), `em or en dash in ${name}`);
  }

  const home = readFileSync(join(ROOT, "docs", "wiki", "Home.md"), "utf8");
  assert.ok(home.includes("27"));
  assert.ok(home.includes(shortCommit));
  assert.ok(home.includes("#rate-karma"));

  const scoring = readFileSync(join(ROOT, "docs", "wiki", "Dual-Pillar-Scoring.md"), "utf8");
  assert.ok(scoring.includes("Grassroots Heart"));
  assert.ok(scoring.includes("#rate-karma"));
});

test("wiki generator is deterministic and detects missing or stale files", () => {
  const folder = mkdtempSync(join(tmpdir(), "sponsor-wiki-"));
  try {
    cpSync(join(ROOT, "dist"), join(folder, "dist"), { recursive: true });
    cpSync(join(ROOT, "data", "impact-karma"), join(folder, "data", "impact-karma"), { recursive: true });
    cpSync(join(ROOT, "product.lock"), join(folder, "product.lock"));

    const missing = writeOrCheckWiki(folder, true);
    assert.equal(missing.length, 2);
    assert.ok(missing[0]?.includes("docs/wiki/Home.md: missing"));
    assert.ok(missing[1]?.includes("docs/wiki/_Sidebar.md: missing"));

    assert.deepEqual(writeOrCheckWiki(folder, false), []);
    const firstHome = readFileSync(join(folder, "docs", "wiki", "Home.md"), "utf8");
    const firstSidebar = readFileSync(join(folder, "docs", "wiki", "_Sidebar.md"), "utf8");

    assert.deepEqual(writeOrCheckWiki(folder, false), []);
    assert.equal(readFileSync(join(folder, "docs", "wiki", "Home.md"), "utf8"), firstHome);
    assert.equal(readFileSync(join(folder, "docs", "wiki", "_Sidebar.md"), "utf8"), firstSidebar);
    assert.deepEqual(writeOrCheckWiki(folder, true), []);

    writeFileSync(join(folder, "docs", "wiki", "Home.md"), `${firstHome}drift\n`, "utf8");
    const staleHome = writeOrCheckWiki(folder, true);
    assert.equal(staleHome.length, 1);
    assert.ok(staleHome[0]?.includes("docs/wiki/Home.md: stale"));

    writeFileSync(join(folder, "docs", "wiki", "Home.md"), firstHome, "utf8");
    writeFileSync(join(folder, "docs", "wiki", "_Sidebar.md"), `${firstSidebar}drift\n`, "utf8");
    const staleSidebar = writeOrCheckWiki(folder, true);
    assert.equal(staleSidebar.length, 1);
    assert.ok(staleSidebar[0]?.includes("docs/wiki/_Sidebar.md: stale"));
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
});
