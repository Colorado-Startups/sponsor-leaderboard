# Colorado Sponsor Leaderboard

Sponsorus is a Hero Agent run by Colorado Startups. It is read-only, powered by AI, can make mistakes, and answers only from Colorado Sponsor Leaderboard data ([`Colorado-Startups/brand@v6.1.0`](https://github.com/Colorado-Startups/brand/releases/tag/v6.1.0), Decisions 147 and 151 to 154).

```mermaid
flowchart LR
  S["Official sponsor websites"] --> D["Verified Sponsor Directory (A to Z)"]
  D --> SP["Sponsorus: AI-powered Hero Agent run by Colorado Startups"]
  SP --> UI["Core-Register UI (Zero keeper art beside sponsor logos)"]
  M["March private D1 receipt intake"] --> P["Paul verifies Past-Year Amount Sponsored ($)"]
  P --> A["Early April verified ranking + 90-day purge"]
  R["Verified founder ratings (N >= 5)"] --> K["Impact Karma (m=10, C=3.0, 24m decay, full-public)"]
```

## Dual-pillar scoring

| Pillar | Measure | Publication rule |
| --- | --- | --- |
| Community Sponsor Dollars (`$`) | Past-year verified cash USD invested into Colorado startup community programs and events (`past_year_sponsored_usd` intake on `coloradostartups.org/sponsor-leaderboard/nominate/`). | March private D1 intake, Paul verifies receipts, early April cash-ranked listing. Raw contracts and receipts purge ninety days after publication. Verified founder-redeemed in-kind perks (`in_kind_value_usd`, never unredeemed credit pool caps) display separately as a companion badge. |
| Impact Karma | Seven founder and organizer criteria rated from `1` to `5`. | Verified Colorado Startups account required; one active rating per sponsor per account, updatable anytime. Bayesian prior `C = 3.0` with `m = 10`, `24`-month decay half-life, `N >= 5` minimum public quorum, and `full-public` visibility across all five tiers. Anchor: `#rate-karma` (`karma-sponsors` / `karma_sponsors`) at `https://coloradostartups.org/sponsor-leaderboard/rate/#rate-karma`. |

## Core-Register UI standard

| Rule | Purpose |
| --- | --- |
| Core-register UI only | Keeps sponsor standings readable as an institutional ledger. |
| Zero keeper art beside logos | Prevents mascot characters from appearing adjacent to sponsor logos or brand marks. |
| Range or aggregate proof | Publishes verified dollar tiers without exposing private contract terms or invoices. |

## Locked Colorado Startups regions

| Region slug | Domain | Coverage |
| --- | --- | --- |
| `photon-mountain` | `photonmountain.co` | Boulder, Golden, Arvada, Denver |
| `fluxon-ridge` | `fluxon-ridge.coloradostartups.org` | Colorado Springs, Fountain |
| `plasma-prairie` | `plasma-prairie.coloradostartups.org` | Fort Collins, Loveland, Windsor |
| `neuron-basin` | `neuron-basin.coloradostartups.org` | Fitzsimons and University of Colorado Anschutz |
| `graviton-upland` | `graviton-upland.coloradostartups.org` | Denver International Airport corridor through Aurora to Centennial Airport |
| `therma-mesa` | `thermamesa.co` | Durango and Southwest Colorado |
| `zeolite-plateau` | `zeolite-plateau.coloradostartups.org` | Grand Junction, Fruita, and Palisade |

`elsewhere` is the fallback slug for statewide or outside-corridor sponsors.

## Editions and status

| Artifact | Entries | Status |
| --- | ---: | --- |
| [2026 directory](data/editions/2026-directory.yaml) | 27 | Unranked `honorees`, alphabetical, published `2026-12-11`. |
| [Impact Karma seed](data/impact-karma/2026-seed.json) | 0 eligible entries | `collecting`, `min_ratings = 5`, `full-public`, no inferred ratings. |
| Verified April dollars edition | Pending March intake | Zero inferred sponsorship dollar totals in git. |

## Sponsorus MCP (`io.github.Colorado-Startups/sponsorus`)

**Sponsorus is a Hero Agent run by Colorado Startups. It is read-only, powered by AI, can make mistakes, and answers only from Colorado Sponsor Leaderboard data.** Its tools are read-only: `search_sponsors`, `sponsor_profile`, `top_community_sponsors`, `sponsor_impact_karma`, and `sponsor_quadrant_summary`.

| Mode | Endpoint or command | Protocol support |
| --- | --- | --- |
| Streamable HTTP (Worker) | `https://coloradostartups.org/mcp/leaderbeard` | Free [Colorado Startups](https://coloradostartups.org/login/) OAuth 2.1 account; dual-spec `2026-07-28` and `2025-06-18`. |
| Local Stdio | `node mcp/stdio-server.ts` | Offline read-only JSON-RPC over stdio against `dist/sponsors.json`. |

## Public resources and verification

| Resource | Link |
| --- | --- |
| Public Project Board | [Sponsor Leaderboard (#40)](https://github.com/orgs/Colorado-Startups/projects/40) |
| Repository Issues | [Bugs & Prioritized Queue](https://github.com/Colorado-Startups/sponsor-leaderboard/issues) |
| Visual Wiki | [Home](docs/wiki/Home.md) |
| Scoring Spec | [Dual-Pillar Scoring](docs/wiki/Dual-Pillar-Scoring.md) |
| MCP Guide | [Sponsorus MCP](docs/wiki/Sponsorus-MCP.md) |
| Rubric | [rubric/tracks.json](rubric/tracks.json) |
| Sponsor catalog | [data/sponsors/](data/sponsors/) |

```sh
npx tsc --noEmit
node tools/checks.ts --self-test
node tools/checks.ts
node scripts/validate_and_build.ts --self-test
node scripts/validate_and_build.ts --check
node scripts/generate_wiki.ts --check
node --test scripts/test_sponsors.ts
node --test mcp/test-stdio.ts
node --test worker/test/worker.test.ts
```
