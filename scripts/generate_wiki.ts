#!/usr/bin/env node
/**
 * Deterministically generate docs/wiki/Home.md and docs/wiki/_Sidebar.md
 * from dist/sponsors.json, dist/stats.json, data/impact-karma/2026-seed.json,
 * and product.lock.
 *
 *   node scripts/generate_wiki.ts          write docs/wiki/Home.md and docs/wiki/_Sidebar.md
 *   node scripts/generate_wiki.ts --check  verify generated wiki files are current
 *
 * Uses only built-in Node modules and local validator exports.
 */

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import {
  REGION_SLUGS,
  SPONSOR_TYPES,
  type SponsorRecord,
} from "./validate_and_build.ts";

export interface ProductLock {
  upstream: string;
  ref: string;
  commit: string;
  updatedAt: string;
}

export interface SponsorBundle {
  edition: string;
  kind: string;
  sponsors: SponsorRecord[];
}

export interface SponsorStats {
  edition: string;
  sponsor_count: number;
  regions: Record<string, number>;
  sponsor_types: Record<string, number>;
}

export interface ImpactKarmaSeed {
  edition: string;
  status: string;
  min_ratings: number;
  visibility_mode: string;
  entries: unknown[];
}

function readText(filePath: string): string {
  return fs.readFileSync(filePath, "utf8");
}

function loadJson<T>(filePath: string): T {
  return JSON.parse(readText(filePath)) as T;
}

function compareCodeUnits(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

function sortedCountsDesc(counts: Record<string, number>): Array<[string, number]> {
  return Object.entries(counts).sort((a, b) => {
    if (b[1] !== a[1]) return b[1] - a[1];
    return compareCodeUnits(a[0], b[0]);
  });
}

export function renderWikiHome(
  bundle: SponsorBundle,
  stats: SponsorStats,
  karmaSeed: ImpactKarmaSeed,
  lock: ProductLock,
): string {
  const streetPinnedCount = bundle.sponsors.filter(
    (sponsor) => typeof sponsor.lat === "number" && typeof sponsor.lon === "number",
  ).length;
  const sourceCount = bundle.sponsors.reduce(
    (acc, sponsor) => acc + sponsor.sources.length,
    0,
  );

  const regionCounts = new Map<string, number>();
  for (const slug of REGION_SLUGS) {
    regionCounts.set(slug, 0);
  }
  let unassignedCount = 0;
  const hqCounts: Record<string, number> = {};
  for (const sponsor of bundle.sponsors) {
    if (typeof sponsor.region === "string" && regionCounts.has(sponsor.region)) {
      regionCounts.set(sponsor.region, (regionCounts.get(sponsor.region) ?? 0) + 1);
    } else {
      unassignedCount += 1;
    }
    hqCounts[sponsor.hq_city] = (hqCounts[sponsor.hq_city] ?? 0) + 1;
  }

  const regionRows: string[] = [];
  for (const slug of REGION_SLUGS) {
    regionRows.push(`| \`${slug}\` | ${regionCounts.get(slug) ?? 0} |`);
  }
  if (unassignedCount > 0) {
    regionRows.push(`| \`unassigned\` | ${unassignedCount} |`);
  }

  const typeCounts: Record<string, number> = {};
  for (const kind of SPONSOR_TYPES) {
    typeCounts[kind] = stats.sponsor_types[kind] ?? 0;
  }
  for (const [kind, count] of Object.entries(stats.sponsor_types)) {
    if (!Object.hasOwn(typeCounts, kind)) {
      typeCounts[kind] = count;
    }
  }
  const typeEntries = sortedCountsDesc(typeCounts);
  const activeTypeCount = typeEntries.filter(([, count]) => count > 0).length;
  const typeRows = typeEntries.map(([kind, count]) => `| \`${kind}\` | ${count} |`);

  const hqEntries = sortedCountsDesc(hqCounts);
  const topHqRows = hqEntries
    .filter(([, count]) => count >= 2)
    .map(([city, count]) => `| ${city} | ${count} |`);

  const shortCommit = lock.commit.slice(0, 7);

  const lines: string[] = [
    "# 🏅 Sponsor Leaderboard Wiki (`Sponsorus`)",
    "",
    "Sponsorus is a Hero Agent run by Colorado Startups. It is read-only, powered by AI, can make mistakes, and answers only from Colorado Sponsor Leaderboard data.",
    "",
    "```mermaid",
    "flowchart LR",
    `  DIR["🏢 ${stats.sponsor_count} Verified Sponsors<br/>(A to Z, First-Party HTTPS)"] --> CFG["⚙️ leaderboard.config.yaml<br/>+ product.lock (Leaderbeard)"]`,
    '  IN["🌱 March Private D1 Intake<br/>Past-Year Amount Sponsored ($)<br/>+ Verified Account & Turnstile Ratings"] -->|"Maintainer Verifies"| PUB["🏆 April Public Reveal<br/>Verified Ranges + 24m Decay Bayesian"]',
    '  PUB --> PURGE["🧹 90-Day Worker Purge<br/>Raw Contracts Deleted"]',
    '  PUB --> WEB["🌐 coloradostartups.org/sponsor-leaderboard/<br/>Core-Register UI (Zero keeper art beside logos)"]',
    '  PUB --> MCP["🤖 Dual-Spec Sponsorus /mcp<br/>2026-07-28 + 2025-06-18"]',
    "  classDef priv fill:#FEF2F2,stroke:#DC2626,color:#7F1D1D",
    "  classDef pub fill:#ECFDF5,stroke:#059669,color:#065F46",
    "  classDef mcp fill:#F5F3FF,stroke:#7C3AED,color:#4C1D95",
    "  class IN,PURGE priv",
    "  class DIR,CFG,PUB,WEB pub",
    "  class MCP mcp",
    "```",
    "",
    "## 📚 Wiki Pages",
    "",
    "| Page | Covers |",
    "| --- | --- |",
    "| [Home](Home) | Dataset snapshot, regions, sponsor types, headquarters, architecture guards, and Board `#40` links |",
    "| [Dual-Pillar Scoring](Dual-Pillar-Scoring) | Past-year verified Amount Sponsored (`$`), 90-day raw contract purge, and 7-criteria Bayesian Impact Karma |",
    "| [Sponsorus MCP](Sponsorus-MCP) | Dual-spec `2026-07-28` (`server/discover`) and `2025-06-18` (`initialize`), stdio, and OIDC registry |",
    "",
    "## 📊 Dataset Snapshot",
    "",
    "| Metric | Value |",
    "| --- | --- |",
    `| Current edition | \`${bundle.edition}\` (unranked \`${bundle.kind}\`, A to Z) |`,
    `| Verified sponsor organizations | ${stats.sponsor_count} |`,
    `| First-party official sources | ${sourceCount} |`,
    `| Street-pinned coordinates | ${streetPinnedCount} / ${stats.sponsor_count} |`,
    `| Sponsor types | ${activeTypeCount} |`,
    `| Distinct Colorado headquarters | ${hqEntries.length} |`,
    `| Impact Karma | \`${karmaSeed.status}\` (${karmaSeed.entries.length} entries, quorum \`N >= ${karmaSeed.min_ratings}\`, \`${karmaSeed.visibility_mode}\`) |`,
    "| Next verified reveal | Early April verified edition ranking organizations by past-year verified Colorado community sponsorship dollars (`$`). |",
    `| Upstream engine pin | \`${lock.upstream}@${shortCommit}\` |`,
    "",
    "## 🗺️ Regions",
    "",
    "| Region | Organizations |",
    "| --- | ---: |",
    ...regionRows,
    "",
    "## 🏢 Sponsor Types",
    "",
    "| Sponsor Type | Organizations |",
    "| --- | ---: |",
    ...typeRows,
    "",
    "## 🏙️ Headquarters",
    "",
    `Cities with 2 or more listed organizations across ${hqEntries.length} distinct headquarters.`,
    "",
    "| City | Organizations |",
    "| --- | ---: |",
    ...topHqRows,
    "",
    "## 🏗️ Architecture & Guards",
    "",
    "| Layer | Role | Guard |",
    "| --- | --- | --- |",
    "| Single live host | `coloradostartups.org` (`coloradostartups-site` Worker + `coloradostartups` D1) | Canonical feed published from `dist/sponsors.json` and `dist/stats.json` |",
    "| Core-Register UI | Institutional ledger presentation on `coloradostartups.org/sponsor-leaderboard/` | Zero keeper art beside sponsor logos or brand marks |",
    "| Reference template (`worker/`) | Reusable Cloudflare Worker + D1 template | `90`-day raw contract purge and zero unverified dollar totals in git |",
    "| Community config (`leaderboard.config.yaml`) | `sponsors` topic, `Sponsorus` Hero Agent, March intake, April reveal | `90`-day raw purge, `C = 3.0`, `m = 10`, `24`-month decay, `full-public` |",
    "| Dual-spec MCP (`mcp/`) | `https://coloradostartups.org/mcp/sponsorus` (`io.github.Colorado-Startups/sponsorus`) | `2026-07-28` + `2025-06-18`, offline `mcp/stdio-server.ts` |",
    "| Automated wiki mirror | `.github/workflows/wiki.yml` | Mirrors `docs/wiki/` on every push to `main` touching `docs/wiki/**` |",
    "| `#rate-karma` quest hook | `karma-sponsors` (`karma_sponsors` in D1) | Verified Colorado Startups account required; one active rating per sponsor per account, updatable anytime, at `https://coloradostartups.org/sponsor-leaderboard/rate/#rate-karma` |",
    "",
    "## 🎯 Project Board & Trackers",
    "",
    "| Tracker | Link |",
    "| --- | --- |",
    "| Board `#40` | [Sponsor Leaderboard Project Board](https://github.com/orgs/Colorado-Startups/projects/40) |",
    "| Issue `#9` | [Run March 2027 verified past-year Community Sponsor Dollars intake for April reveal](https://github.com/Colorado-Startups/sponsor-leaderboard/issues/9) |",
    "| Issue `#10` | [Publish live Sponsorus D1 Impact Karma once N >= 5 verified ratings quorum is reached](https://github.com/Colorado-Startups/sponsor-leaderboard/issues/10) |",
    "| Issue `#11` | [Expand verified Colorado sponsor directory beyond initial 14 organizations](https://github.com/Colorado-Startups/sponsor-leaderboard/issues/11) |",
    "| Verification and 90-day purge runbook | [ops/runbooks/promote-submissions.md](https://github.com/Colorado-Startups/website/blob/main/ops/runbooks/promote-submissions.md) |",
    "| All Issues | [Repository Issues](https://github.com/Colorado-Startups/sponsor-leaderboard/issues) |",
    "| Live leaderboard | [coloradostartups.org/sponsor-leaderboard/](https://coloradostartups.org/sponsor-leaderboard/) |",
    "| Upstream engine | [Leaderbeard Wiki](https://github.com/Colorado-Startups/leaderbeard/wiki) |",
    "| Guildalf Community Gate | [Project #30](https://github.com/orgs/Colorado-Startups/projects/30) |",
    "",
  ];

  return lines.join("\n");
}

export function renderWikiSidebar(
  bundle: SponsorBundle,
  stats: SponsorStats,
): string {
  const activeTypeCount = Object.values(stats.sponsor_types).filter((count) => count > 0).length;
  const lines: string[] = [
    "# 🏅 Sponsor Leaderboard (`Sponsorus`)",
    "",
    `${stats.sponsor_count} organizations across ${activeTypeCount} sponsor types (\`${bundle.edition}\`, unranked).`,
    "",
    "## 🧭 Navigate",
    "- [🏠 Home](Home)",
    "- [📊 Dual-Pillar Scoring](Dual-Pillar-Scoring)",
    "- [🤖 Sponsorus MCP](Sponsorus-MCP)",
    "- [🎯 Project board #40](https://github.com/orgs/Colorado-Startups/projects/40)",
    "- [🐛 Issues](https://github.com/Colorado-Startups/sponsor-leaderboard/issues)",
    "- [📦 Code and docs](https://github.com/Colorado-Startups/sponsor-leaderboard)",
    "- [🌐 Live leaderboard](https://coloradostartups.org/sponsor-leaderboard/)",
    "- [🔌 Sponsorus MCP](https://coloradostartups.org/connect/#sponsorus)",
    "",
    "## 🏛️ Ecosystem Hubs",
    "- [🏔️ Website](https://github.com/Colorado-Startups/website/wiki)",
    "- [🧔 Leaderbeard Engine](https://github.com/Colorado-Startups/leaderbeard/wiki)",
    "- [🚀 Startup Leaderboard](https://github.com/Colorado-Startups/startup-leaderboard/wiki)",
    "- [💎 Investor Leaderboard](https://github.com/Colorado-Startups/investor-leaderboard/wiki)",
    "- [🧑‍🏫 Mentor Leaderboard](https://github.com/Colorado-Startups/mentor-leaderboard/wiki)",
    "- [🛠️ Contributor Leaderboard](https://github.com/Colorado-Startups/contributor-leaderboard/wiki)",
    "- [📅 Events](https://github.com/Colorado-Startups/events/wiki)",
    "- [🧭 Resources](https://github.com/Colorado-Startups/resources/wiki)",
    "- [🪙 Perks](https://github.com/Colorado-Startups/perks/wiki)",
    "- [🏰 Guildalf Community](https://github.com/Colorado-Startups/guildalf/wiki)",
    "",
  ];

  return lines.join("\n");
}

export function writeOrCheckWiki(root: string, checkOnly: boolean): string[] {
  const bundle = loadJson<SponsorBundle>(path.join(root, "dist", "sponsors.json"));
  const stats = loadJson<SponsorStats>(path.join(root, "dist", "stats.json"));
  const karmaSeed = loadJson<ImpactKarmaSeed>(path.join(root, "data", "impact-karma", "2026-seed.json"));
  const lock = loadJson<ProductLock>(path.join(root, "product.lock"));

  const outputs: ReadonlyArray<readonly [string, string]> = [
    [path.join(root, "docs", "wiki", "Home.md"), renderWikiHome(bundle, stats, karmaSeed, lock)],
    [path.join(root, "docs", "wiki", "_Sidebar.md"), renderWikiSidebar(bundle, stats)],
  ];

  const findings: string[] = [];
  for (const [filePath, wanted] of outputs) {
    const rel = path.relative(root, filePath).split(path.sep).join("/");
    if (checkOnly) {
      if (!fs.existsSync(filePath)) {
        findings.push(`${rel}: missing; run node scripts/generate_wiki.ts`);
      } else if (readText(filePath).replace(/\r\n/g, "\n") !== wanted) {
        findings.push(`${rel}: stale; run node scripts/generate_wiki.ts`);
      }
    } else {
      fs.mkdirSync(path.dirname(filePath), { recursive: true });
      fs.writeFileSync(filePath, wanted, "utf8");
    }
  }
  return findings;
}

export function main(argv: readonly string[]): number {
  const args = argv.slice(2);
  if (args.length > 1 || (args.length === 1 && args[0] !== "--check")) {
    console.log("  node scripts/generate_wiki.ts          write docs/wiki/Home.md and docs/wiki/_Sidebar.md");
    console.log("  node scripts/generate_wiki.ts --check  verify generated wiki files are current");
    return 2;
  }

  const here = path.dirname(fileURLToPath(import.meta.url));
  const root = path.dirname(here);
  const checkOnly = args.length === 1 && args[0] === "--check";

  try {
    const findings = writeOrCheckWiki(root, checkOnly);
    for (const finding of findings) {
      console.log(`wiki: ${finding}`);
    }
    if (findings.length > 0) {
      console.log(`wiki: ${findings.length} finding(s)`);
      return 1;
    }
    const action = checkOnly ? "current" : "built";
    console.log(`wiki: clean; generated wiki files ${action}`);
    return 0;
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    console.log(`wiki: could not check: ${message} (infrastructure, not a finding)`);
    return 2;
  }
}

const isMain =
  process.argv[1] !== undefined && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  process.exitCode = main(process.argv);
}
