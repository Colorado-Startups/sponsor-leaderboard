// Sponsorus Leaderboard Engine Worker: Cloudflare Free Edge host for Core-Register UI,
// sponsors.json, stats.json, impact-karma.json, and dual-spec Streamable HTTP /mcp.
// Runs in-memory with zero filesystem or Node-runtime reads at request time.

import distImpactKarma from "../../dist/impact-karma.json" with { type: "json" };
import distSponsors from "../../dist/sponsors.json" with { type: "json" };
import distStats from "../../dist/stats.json" with { type: "json" };
import {
  createSponsorusCore,
  DISCLOSURE,
  SERVER_INFO,
  SUPPORTED_PROTOCOL_VERSIONS,
  type ImpactKarmaSeed,
  type SponsorDirectoryBundle,
} from "../../mcp/core.ts";

import {
  BAYESIAN_PRIOR_MEAN,
  BAYESIAN_SHRINKAGE_M,
  DECAY_HALF_LIFE_MONTHS,
  RATING_MIN_PUBLIC,
} from "./tiers.ts";

export interface StatsBundle {
  readonly edition: string;
  readonly sponsor_count: number;
  readonly regions: Readonly<Record<string, number>>;
  readonly sponsor_types: Readonly<Record<string, number>>;
}

export interface WorkerEnv {
  readonly REBUILD_WEBHOOK_URL?: string;
}

export const RATE_KARMA_ANCHOR = "#rate-karma";
export const KARMA_QUEST_KEY = "karma-sponsors";
export const MEMBER_QUEST_ID = "karma_sponsors";
export const CANONICAL_RATE_URL = "https://coloradostartups.org/sponsor-leaderboard/rate/#rate-karma";

const CORS_HEADERS: Readonly<Record<string, string>> = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Accept, Mcp-Session-Id, MCP-Protocol-Version, Mcp-Method, Mcp-Name",
};

function esc(value: unknown): string {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function validUrl(url: unknown): string {
  const text = String(url ?? "").trim();
  if (!text || text.length > 500 || /[\u0000-\u0020]/.test(text)) return "";
  try {
    const u = new URL(text);
    return /^https?:$/.test(u.protocol) ? u.toString() : "";
  } catch {
    return "";
  }
}

export function renderCoreRegisterHtml(
  bundle: SponsorDirectoryBundle,
  stats: StatsBundle,
  origin: string,
): string {
  const sponsors = bundle.sponsors ?? [];
  const regionRows = Object.entries(stats.regions ?? {})
    .sort(([a, na], [b, nb]) => nb - na || a.localeCompare(b))
    .map(([region, n]) => `<tr><td><code>${esc(region)}</code></td><td>${n}</td></tr>`)
    .join("");
  // Core-register UI only: plain institutional register rows, zero keeper art beside sponsor names or marks.
  const sponsorRows = sponsors
    .map((sponsor) => {
      const safeUrl = validUrl(sponsor.website);
      const link = safeUrl
        ? `<a href="${esc(safeUrl)}" rel="noopener noreferrer">${esc(sponsor.name)}</a>`
        : esc(sponsor.name);
      return `<tr><td>${link}</td><td>${esc(sponsor.hq_city)}</td><td><code>${esc(sponsor.region)}</code></td><td>${esc(sponsor.support_types.join(", "))}</td></tr>`;
    })
    .join("");

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Colorado Sponsor Leaderboard | Core-Register UI</title>
<style>
:root{color-scheme:only light;--bg:#FFFFFF;--surface:#F2F4F8;--ink:#001970;--dim:#384C8F;--rule:#D6DAE8;--gold:#FFD100}
body{margin:0;background:var(--bg);color:var(--ink);font:16px/1.5 system-ui,-apple-system,sans-serif}
main{max-width:62rem;margin:0 auto;padding:2rem 1rem}
.card{background:var(--surface);border:1px solid var(--rule);border-radius:10px;padding:1rem;margin:1rem 0}
.kpis{display:flex;gap:1rem;flex-wrap:wrap}
.kpi{background:var(--bg);border:1px solid var(--rule);border-radius:8px;padding:.75rem 1rem}
.btn{display:inline-block;background:var(--gold);color:var(--ink);font-weight:700;padding:.5rem .9rem;border-radius:6px;text-decoration:none}
table{width:100%;border-collapse:collapse;background:var(--bg)}td,th{text-align:left;padding:.5rem;border-bottom:1px solid var(--rule)}
.meta{color:var(--dim);font-size:.9rem}
</style>
</head>
<body>
<main>
<h1>Colorado Sponsor Leaderboard</h1>
<p>${esc(DISCLOSURE)} Core-Register UI only (zero keeper art beside sponsor logos).</p>
<div class="kpis">
  <div class="kpi"><strong>${sponsors.length}</strong> verified directory sponsors</div>
  <div class="kpi"><strong>C = ${BAYESIAN_PRIOR_MEAN.toFixed(1)}, m = ${BAYESIAN_SHRINKAGE_M}</strong> Impact Karma (${DECAY_HALF_LIFE_MONTHS}m decay, N >= ${RATING_MIN_PUBLIC} full-public)</div>
  <div class="kpi"><strong>${esc(origin)}/mcp/sponsorus</strong> Dual-spec MCP (2026-07-28 + 2025-06-18)</div>
</div>
<div class="card">
  <h2>Open Data &amp; Feeds</h2>
  <p><a class="btn" href="/sponsors.json">sponsors.json</a> <a href="/stats.json">stats.json</a> | <a href="/impact-karma.json">impact-karma.json</a> | <a href="/mcp/sponsorus">/mcp/sponsorus discovery</a></p>
</div>
<section id="rate-karma" class="card" data-quest-key="${KARMA_QUEST_KEY}" data-member-quest-id="${MEMBER_QUEST_ID}" data-fast-path="verified-member">
  <h2>Rate Impact Karma (7 Criteria)</h2>
  <p>Rating requires a verified Colorado Startups account. Each account holds one rating per sponsor and can update it anytime on <a href="${CANONICAL_RATE_URL}">coloradostartups.org/sponsor-leaderboard/rate/#rate-karma</a>. Your first rating completes the quest (<code>${KARMA_QUEST_KEY}</code> / <code>${MEMBER_QUEST_ID}</code>).</p>
  <p><a class="btn" href="${CANONICAL_RATE_URL}">Rate a Sponsor</a></p>
</section>
<div class="card">
  <h2>Regional Coverage</h2>
  <table><thead><tr><th>Region</th><th>Sponsors</th></tr></thead><tbody>${regionRows}</tbody></table>
</div>
<div class="card">
  <h2>Verified Sponsor Register (Unranked A to Z)</h2>
  <table><thead><tr><th>Sponsor</th><th>City</th><th>Region</th><th>Support Types</th></tr></thead><tbody>${sponsorRows}</tbody></table>
</div>
</main>
</body>
</html>`;
}

export function createWorkerApp(
  bundle: SponsorDirectoryBundle = distSponsors as SponsorDirectoryBundle,
  stats: StatsBundle = distStats as StatsBundle,
  impactKarma: ImpactKarmaSeed = distImpactKarma as ImpactKarmaSeed,
) {
  const core = createSponsorusCore(bundle, impactKarma);

  return {
    async fetch(request: Request): Promise<Response> {
      const url = new URL(request.url);
      if (request.method === "OPTIONS") {
        return new Response(null, { status: 204, headers: CORS_HEADERS });
      }
      if (url.pathname === "/" && request.method === "GET") {
        return new Response(renderCoreRegisterHtml(bundle, stats, url.origin), {
          headers: { "Content-Type": "text/html; charset=utf-8", "X-Content-Type-Options": "nosniff" },
        });
      }
      if (url.pathname === "/sponsors.json" && request.method === "GET") {
        return new Response(JSON.stringify(bundle, null, 2), {
          headers: { "Content-Type": "application/json; charset=utf-8", ...CORS_HEADERS },
        });
      }
      if (url.pathname === "/stats.json" && request.method === "GET") {
        return new Response(JSON.stringify(stats, null, 2), {
          headers: { "Content-Type": "application/json; charset=utf-8", ...CORS_HEADERS },
        });
      }
      if (url.pathname === "/impact-karma.json" && request.method === "GET") {
        return new Response(JSON.stringify(impactKarma, null, 2), {
          headers: { "Content-Type": "application/json; charset=utf-8", ...CORS_HEADERS },
        });
      }
      if (url.pathname === "/.well-known/oauth-protected-resource" && request.method === "GET") {
        return new Response(
          JSON.stringify({
            resource: `${url.origin}/mcp/sponsorus`,
            scopes_supported: ["mcp:read"],
            bearer_methods_supported: [],
            resource_documentation: "https://github.com/Colorado-Startups/sponsor-leaderboard",
          }),
          { headers: { "Content-Type": "application/json; charset=utf-8", ...CORS_HEADERS } },
        );
      }
      if (url.pathname === "/mcp" || url.pathname === "/mcp/sponsorus") {
        if (request.method === "GET") {
          const accept = (request.headers.get("accept") ?? "").toLowerCase();
          if (accept.includes("text/event-stream")) {
            return new Response("Method Not Allowed", {
              status: 405,
              headers: { Allow: "POST, OPTIONS", "Content-Type": "text/plain; charset=utf-8", ...CORS_HEADERS },
            });
          }
          return new Response(
            JSON.stringify({
              id: SERVER_INFO.id,
              name: SERVER_INFO.name,
              title: SERVER_INFO.title,
              transport: "streamable-http",
              protocols: [...SUPPORTED_PROTOCOL_VERSIONS],
              mcp: `${url.origin}/mcp/sponsorus`,
              instructions: DISCLOSURE,
              readOnly: true,
            }),
            { headers: { "Content-Type": "application/json; charset=utf-8", ...CORS_HEADERS } },
          );
        }
        if (request.method === "POST") {
          let message: unknown;
          try {
            message = JSON.parse(await request.text());
          } catch {
            return new Response(
              JSON.stringify({ jsonrpc: "2.0", id: null, error: { code: -32700, message: "Parse error" } }),
              { headers: { "Content-Type": "application/json; charset=utf-8", ...CORS_HEADERS } },
            );
          }
          const out = core.handlePayload(message);
          if (out === null) {
            return new Response(null, { status: 202, headers: CORS_HEADERS });
          }
          return new Response(JSON.stringify(out), {
            headers: { "Content-Type": "application/json; charset=utf-8", ...CORS_HEADERS },
          });
        }
      }
      return new Response("Not Found", { status: 404, headers: { "Content-Type": "text/plain; charset=utf-8" } });
    },

    async scheduled(event: { readonly cron?: string }, env: WorkerEnv = {}): Promise<void> {
      console.log(
        JSON.stringify({
          event: "weekly-sponsor-check",
          cron: event.cron ?? "manual",
          webhookConfigured: Boolean(env.REBUILD_WEBHOOK_URL),
        }),
      );
    },
  };
}

export default createWorkerApp();
