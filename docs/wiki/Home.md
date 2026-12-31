# 🏅 Sponsor Leaderboard Wiki (`Sponsorus`)

Sponsorus is a Hero Agent run by Colorado Startups. It is read-only, powered by AI, can make mistakes, and answers only from Colorado Sponsor Leaderboard data.

```mermaid
flowchart LR
  DIR["🏢 27 Verified Sponsors<br/>(A to Z, First-Party HTTPS)"] --> CFG["⚙️ leaderboard.config.yaml<br/>+ product.lock (Leaderbeard)"]
  IN["🌱 March Private D1 Intake<br/>Past-Year Amount Sponsored ($)<br/>+ Verified Account & Turnstile Ratings"] -->|"Maintainer Verifies"| PUB["🏆 April Public Reveal<br/>Verified Ranges + 24m Decay Bayesian"]
  PUB --> PURGE["🧹 90-Day Worker Purge<br/>Raw Contracts Deleted"]
  PUB --> WEB["🌐 coloradostartups.org/sponsor-leaderboard/<br/>Core-Register UI (Zero keeper art beside logos)"]
  PUB --> MCP["🤖 Dual-Spec Sponsorus /mcp<br/>2026-07-28 + 2025-06-18"]
  classDef priv fill:#FEF2F2,stroke:#DC2626,color:#7F1D1D
  classDef pub fill:#ECFDF5,stroke:#059669,color:#065F46
  classDef mcp fill:#F5F3FF,stroke:#7C3AED,color:#4C1D95
  class IN,PURGE priv
  class DIR,CFG,PUB,WEB pub
  class MCP mcp
```

## 📚 Wiki Pages

| Page | Covers |
| --- | --- |
| [Home](Home) | Dataset snapshot, regions, sponsor types, headquarters, architecture guards, and Board `#40` links |
| [Dual-Pillar Scoring](Dual-Pillar-Scoring) | Past-year verified Amount Sponsored (`$`), 90-day raw contract purge, and 7-criteria Bayesian Impact Karma |
| [Sponsorus MCP](Sponsorus-MCP) | Dual-spec `2026-07-28` (`server/discover`) and `2025-06-18` (`initialize`), stdio, and OIDC registry |

## 📊 Dataset Snapshot

| Metric | Value |
| --- | --- |
| Current edition | `2026-directory` (unranked `honorees`, A to Z) |
| Verified sponsor organizations | 27 |
| First-party official sources | 28 |
| Street-pinned coordinates | 13 / 27 |
| Sponsor types | 7 |
| Distinct Colorado headquarters | 9 |
| Impact Karma | `collecting` (0 entries, quorum `N >= 5`, `full-public`) |
| Next verified reveal | Early April verified edition ranking organizations by past-year verified Colorado community sponsorship dollars (`$`). |
| Upstream engine pin | `Colorado-Startups/leaderbeard@6690987` |

## 🗺️ Regions

| Region | Organizations |
| --- | ---: |
| `photon-mountain` | 12 |
| `fluxon-ridge` | 2 |
| `plasma-prairie` | 6 |
| `neuron-basin` | 3 |
| `graviton-upland` | 3 |
| `therma-mesa` | 1 |
| `zeolite-plateau` | 0 |
| `elsewhere` | 0 |

## 🏢 Sponsor Types

| Sponsor Type | Organizations |
| --- | ---: |
| `corporate-partner` | 6 |
| `service-provider` | 6 |
| `economic-development` | 5 |
| `accounting-firm` | 3 |
| `legal-firm` | 3 |
| `civic-nonprofit` | 2 |
| `industry-association` | 2 |
| `cloud-platform` | 0 |

## 🏙️ Headquarters

Cities with 2 or more listed organizations across 9 distinct headquarters.

| City | Organizations |
| --- | ---: |
| Denver | 9 |
| Fort Collins | 6 |
| Centennial | 3 |
| Aurora | 2 |
| Boulder | 2 |
| Colorado Springs | 2 |

## 🏗️ Architecture & Guards

| Layer | Role | Guard |
| --- | --- | --- |
| Single live host | `coloradostartups.org` (`coloradostartups-site` Worker + `coloradostartups` D1) | Canonical feed published from `dist/sponsors.json` and `dist/stats.json` |
| Core-Register UI | Institutional ledger presentation on `coloradostartups.org/sponsor-leaderboard/` | Zero keeper art beside sponsor logos or brand marks |
| Reference template (`worker/`) | Reusable Cloudflare Worker + D1 template | `90`-day raw contract purge and zero unverified dollar totals in git |
| Community config (`leaderboard.config.yaml`) | `sponsors` topic, `Sponsorus` Hero Agent, March intake, April reveal | `90`-day raw purge, `C = 3.0`, `m = 10`, `24`-month decay, `full-public` |
| Dual-spec MCP (`mcp/`) | `https://coloradostartups.org/mcp/sponsorus` (`io.github.Colorado-Startups/sponsorus`) | `2026-07-28` + `2025-06-18`, offline `mcp/stdio-server.ts` |
| Automated wiki mirror | `.github/workflows/wiki.yml` | Mirrors `docs/wiki/` on every push to `main` touching `docs/wiki/**` |
| `#rate-karma` quest hook | `karma-sponsors` (`karma_sponsors` in D1) | Verified Colorado Startups account required; one active rating per sponsor per account, updatable anytime, at `https://coloradostartups.org/sponsor-leaderboard/rate/#rate-karma` |

## 🎯 Project Board & Trackers

| Tracker | Link |
| --- | --- |
| Board `#40` | [Sponsor Leaderboard Project Board](https://github.com/orgs/Colorado-Startups/projects/40) |
| Issue `#9` | [Run March 2027 verified past-year Community Sponsor Dollars intake for April reveal](https://github.com/Colorado-Startups/sponsor-leaderboard/issues/9) |
| Issue `#10` | [Publish live Sponsorus D1 Impact Karma once N >= 5 verified ratings quorum is reached](https://github.com/Colorado-Startups/sponsor-leaderboard/issues/10) |
| Issue `#11` | [Expand verified Colorado sponsor directory beyond initial 14 organizations](https://github.com/Colorado-Startups/sponsor-leaderboard/issues/11) |
| Verification and 90-day purge runbook | [ops/runbooks/promote-submissions.md](https://github.com/Colorado-Startups/website/blob/main/ops/runbooks/promote-submissions.md) |
| All Issues | [Repository Issues](https://github.com/Colorado-Startups/sponsor-leaderboard/issues) |
| Live leaderboard | [coloradostartups.org/sponsor-leaderboard/](https://coloradostartups.org/sponsor-leaderboard/) |
| Upstream engine | [Leaderbeard Wiki](https://github.com/Colorado-Startups/leaderbeard/wiki) |
| Guildalf Community Gate | [Project #30](https://github.com/orgs/Colorado-Startups/projects/30) |
