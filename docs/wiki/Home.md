# Sponsor Leaderboard Visual Wiki

Sponsorus is an AI agent run by Colorado Startups.

```mermaid
flowchart LR
  DIR["Verified Sponsor Directory (A to Z)"] --> REG["Core-Register UI (Zero keeper art beside logos)"]
  DOLLARS["3-Year Community Sponsor Dollars ($)"] --> QUAD["2D Proof x Impact Karma Quadrant"]
  KARMA["7-Criteria Impact Karma (C=3.0, m=10, 24m decay)"] --> QUAD
  QUAD --> MCP["Sponsorus MCP (2026-07-28 + 2025-06-18)"]
```

## Wiki pages

| Page | Covers |
| --- | --- |
| [Home](Home.md) | Repository overview, Core-Register UI standard, and Project Board #40 navigation |
| [Dual-Pillar Scoring](Dual-Pillar-Scoring.md) | 3-year verified Community Sponsor Dollars (`$`) and 7-criteria Impact Karma math |
| [Sponsorus MCP](Sponsorus-MCP.md) | Dual-spec `2026-07-28` (`server/discover`) and `2025-06-18` (`initialize`), stdio, and OIDC `server.json` |

## Architecture boundaries

| Layer | Runtime | Public boundary |
| --- | --- | --- |
| Directory & Validator (`scripts/`, `data/`) | Node 24 strict TypeScript | First-party HTTPS URLs only; zero raw contracts or email addresses |
| Edge Runtime (`worker/`) | Cloudflare Workers + D1 | Core-Register HTML UI, JSON feeds, and Streamable HTTP `/mcp` |
| MCP Bridge (`mcp/`) | Pure TypeScript (`core.ts`, `stdio-server.ts`) | Read-only tools with AI agent disclosure in every response |
