# Sponsor Leaderboard Visual Wiki

Sponsorus is a Hero Agent run by Colorado Startups. It is read-only, powered by AI, can make mistakes, and answers only from Colorado Sponsor Leaderboard data (Brand Decision 147, [`Colorado-Startups/brand@v5.10.0`](https://github.com/Colorado-Startups/brand/releases/tag/v5.10.0)).

```mermaid
flowchart LR
  DIR["Verified Sponsor Directory (A to Z)"] --> REG["Core-Register UI (Zero keeper art beside logos)"]
  DOLLARS["Past-Year Amount Sponsored ($)"] --> QUAD["2D Proof x Impact Karma Quadrant"]
  KARMA["7-Criteria Impact Karma (C=3.0, m=10, 24m decay)"] --> QUAD
  QUAD --> MCP["Sponsorus MCP (2026-07-28 + 2025-06-18)"]
```

## Wiki pages

| Page | Covers |
| --- | --- |
| [Home](Home.md) | Repository overview, Core-Register UI standard, and Project Board #40 navigation |
| [Dual-Pillar Scoring](Dual-Pillar-Scoring.md) | Past-year verified Amount Sponsored (`$`) and 7-criteria Impact Karma math |
| [Sponsorus MCP](Sponsorus-MCP.md) | Dual-spec `2026-07-28` (`server/discover`) and `2025-06-18` (`initialize`), stdio, and OIDC `server.json` |

## Work Routing & Board #40

| Priority / State | Item | Target |
| --- | --- | --- |
| `Todo` (`P1`) | `#12` Publish `io.github.Colorado-Startups/sponsorus` to Official MCP Registry via OIDC | [Issue `#12`](https://github.com/Colorado-Startups/sponsor-leaderboard/issues/12) |
| `Todo` (`P1`) | `#11` Expand verified Colorado sponsor directory beyond initial `14` organizations | [Issue `#11`](https://github.com/Colorado-Startups/sponsor-leaderboard/issues/11) |
| `Todo` (`P2`) | `#10` Publish live Sponsorus D1 Impact Karma (`N >= 5` quorum, `m = 10`, `24m` decay) | [Issue `#10`](https://github.com/Colorado-Startups/sponsor-leaderboard/issues/10) |
| `Todo` (`P2`) | `#9` Run March 2027 verified past-year Amount Sponsored intake -> April reveal | [Issue `#9`](https://github.com/Colorado-Startups/sponsor-leaderboard/issues/9) |
| `Done` | `S9a` Bootstrap + `S9b` (`14` sponsors) + `S9b-pin` (`leaderbeard`) + `S9c` (`/sponsor-leaderboard/`, `/mcp/sponsorus` via `website#278`) | [Board `#40`](https://github.com/orgs/Colorado-Startups/projects/40) |

## Architecture boundaries

| Layer | Runtime | Public boundary |
| --- | --- | --- |
| Directory & Validator (`scripts/`, `data/`) | Node 24 strict TypeScript | First-party HTTPS URLs only; zero raw contracts or email addresses |
| Edge Runtime (`worker/`) | Cloudflare Workers + D1 | Core-Register HTML UI, JSON feeds, `#rate-karma` (`karma-sponsors` / `karma_sponsors`) hook, and Streamable HTTP `/mcp` |
| MCP Bridge (`mcp/`) | Pure TypeScript (`core.ts`, `stdio-server.ts`) | Read-only tools with AI-powered Hero Agent disclosure in every response |
