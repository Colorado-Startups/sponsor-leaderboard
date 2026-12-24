# Sponsorus MCP

**Sponsorus is a Hero Agent run by Colorado Startups. It is read-only, powered by AI, can make mistakes, and answers only from Colorado Sponsor Leaderboard data.**

```mermaid
flowchart LR
  S1["MCP 2026-07-28 (server/discover)"] --> CORE["Shared mcp/core.ts"]
  S2["MCP 2025-06-18 (initialize)"] --> CORE
  CORE --> HTTP["Cloudflare Worker /mcp + RFC 9728"]
  CORE --> STDIO["Local Stdio Server (mcp/stdio-server.ts)"]
  CORE --> REG["MCP Registry (io.github.Colorado-Startups/sponsorus)"]
```

## Protocol support

| Spec revision | Handshake method | Transport |
| --- | --- | --- |
| `2026-07-28` | `server/discover` | Streamable HTTP (`POST /mcp`) and Stdio |
| `2025-06-18` (plus `2025-11-25`, `2025-03-26`, `2024-11-05`) | `initialize` | Streamable HTTP (`POST /mcp`) and Stdio |

## Read-only tools

| Tool | Purpose |
| --- | --- |
| `search_sponsors` | Filter verified directory sponsors by text query, city, region slug, category, or support type |
| `sponsor_profile` | Fetch first-party profile, region, and support types for a single sponsor ID |
| `top_community_sponsors` | Query annual past-year verified Amount Sponsored (`$`) standings when published |
| `sponsor_impact_karma` | Query 7-criteria Bayesian and 24-month decayed Impact Karma aggregates |
| `sponsor_quadrant_summary` | Summarize Core-Register UI placement across the 2D Dollars x Impact Karma quadrants |

## Registry identity

| Field | Value |
| --- | --- |
| Registry name | `io.github.Colorado-Startups/sponsorus` |
| Remote Streamable HTTP target | `https://coloradostartups.org/mcp/sponsorus` |
| Auth model | Public read-only (`/.well-known/oauth-protected-resource` advertises public read-only scopes) |
| Local test command | `node --test mcp/test-stdio.ts` |
