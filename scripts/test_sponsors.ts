#!/usr/bin/env node
// Unit tests for Sponsor Leaderboard directory, 3-year Community Sponsor Dollars rubric, and Impact Karma scoring.
import assert from "node:assert/strict";
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";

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
    "space-peak",
    "fusion-canyon",
    "genome-basin",
    "aero-plateau",
    "therma-mesa",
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

test("dual-pillar rubric: 3-year March->April Community Sponsor Dollars + 7-criteria Impact Karma", () => {
  const validated = validateTracks(tracksDoc);
  assert.equal(validated.core_register_ui, true);
  assert.equal(validated.tracks[0].window_years, 3);
  assert.equal(validated.tracks[0].collection_month, "March");
  assert.equal(validated.tracks[0].announcement, "Early April");
  assert.equal(validated.tracks[0].raw_contracts_purge_days_after_publish, 90);

  const weightsSum = Object.values(CRITERIA).reduce((acc, bp) => acc + bp, 0);
  assert.equal(weightsSum, 100);
  assert.equal(validated.tracks[1].min_public_ratings, 5);
  assert.equal(validated.tracks[1].visibility_mode, "top-public");
  assert.equal(validated.tracks[1].recency_decay_half_life_months, 24);
  assert.equal(validated.tracks[1].bayesian.m, 10);
  assert.equal(validated.tracks[1].bayesian.prior_mean, 3);
});

test("Impact Karma Bayesian shrinkage (C=3.0, m=10), 24m recency decay, and N>=5 top-public gating", () => {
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

  assert.equal(isTierPublic(tierForScore(4.6), 4, 5, "top-public"), false);
  assert.equal(isTierPublic(tierForScore(4.6), 5, 5, "top-public"), true);
  assert.equal(isTierPublic(tierForScore(2.4), 10, 5, "top-public"), false);
  assert.equal(isTierPublic(tierForScore(2.4), 10, 5, "full-public"), true);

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
  assert.equal(
    eligibleImpactKarma(
      Array.from({ length: 10 }, () => ({ ratings: lowRating, monthsAgo: 0 })),
      tracksDoc,
    ),
    null,
  );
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
