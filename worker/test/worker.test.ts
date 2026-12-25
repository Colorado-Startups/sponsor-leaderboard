#!/usr/bin/env node
// Unit tests for the Sponsorus Cloudflare Worker (Core-Register UI, JSON feeds, dual-spec /mcp, and tiers).
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

import type { ImpactKarmaSeed, SponsorDirectoryBundle } from "../../mcp/core.ts";
import { createWorkerApp, type StatsBundle } from "../src/index.ts";
import { isTierPublic, recencyDecayWeight, tierForScore } from "../src/tiers.ts";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const distSponsors = JSON.parse(readFileSync(path.join(root, "dist/sponsors.json"), "utf8")) as SponsorDirectoryBundle;
const distStats = JSON.parse(readFileSync(path.join(root, "dist/stats.json"), "utf8")) as StatsBundle;
const distKarma = JSON.parse(readFileSync(path.join(root, "dist/impact-karma.json"), "utf8")) as ImpactKarmaSeed;

test("worker renders Core-Register UI (zero keeper art) and serves JSON bundles", async () => {
  const app = createWorkerApp(distSponsors, distStats, distKarma);
  const html = await (await app.fetch(new Request("https://sponsorus.example.com/"))).text();
  assert.match(html, /Colorado Sponsor Leaderboard/);
  assert.match(html, /Core-Register UI only/);
  assert.match(html, /Sponsorus is a Hero Agent run by Colorado Startups\. It is read-only, powered by AI/);
  assert.match(html, /#001970/);
  assert.ok(!/<img|<svg/i.test(html), "Core-Register UI must include zero keeper art beside sponsor logos");
  assert.equal((html.match(/id="rate-karma"/g) ?? []).length, 1);
  assert.ok(html.includes('data-quest-key="karma-sponsors"'));
  assert.ok(html.includes('data-member-quest-id="karma_sponsors"'));
  assert.ok(html.includes('data-fast-path="verified-member"'));
  assert.ok(html.includes("https://coloradostartups.org/sponsor-leaderboard/rate/#rate-karma"));
  assert.ok(html.includes("verified Colorado Startups account"));
  assert.ok(html.includes("one rating per sponsor"));
  assert.ok(html.includes("update it anytime"));
  assert.equal(html.includes("anonymous raters confirm"), false);
  assert.equal(html.includes("Turnstile"), false);

  const sponsorsRes = await app.fetch(new Request("https://sponsorus.example.com/sponsors.json"));
  assert.equal(sponsorsRes.status, 200);
  const payload = (await sponsorsRes.json()) as SponsorDirectoryBundle;
  assert.ok(Array.isArray(payload.sponsors) && payload.sponsors.length >= 14);

  const statsRes = await app.fetch(new Request("https://sponsorus.example.com/stats.json"));
  assert.equal(statsRes.status, 200);

  const karmaRes = await app.fetch(new Request("https://sponsorus.example.com/impact-karma.json"));
  assert.equal(karmaRes.status, 200);

  const rfcRes = await app.fetch(
    new Request("https://sponsorus.example.com/.well-known/oauth-protected-resource"),
  );
  assert.equal(rfcRes.status, 200);
  const rfcBody = (await rfcRes.json()) as { resource: string; scopes_supported: string[] };
  assert.equal(rfcBody.resource, "https://sponsorus.example.com/mcp/sponsorus");
  assert.deepEqual(rfcBody.scopes_supported, ["mcp:read"]);

  const sseRes = await app.fetch(
    new Request("https://sponsorus.example.com/mcp", { headers: { Accept: "text/event-stream" } }),
  );
  assert.equal(sseRes.status, 405);

  const optRes = await app.fetch(new Request("https://sponsorus.example.com/mcp/sponsorus", { method: "OPTIONS" }));
  assert.equal(optRes.status, 204);
  const allowHeaders = optRes.headers.get("Access-Control-Allow-Headers") ?? "";
  assert.match(allowHeaders, /MCP-Protocol-Version/);
  assert.match(allowHeaders, /Mcp-Method/);
  assert.match(allowHeaders, /Mcp-Name/);
});

test("worker handles dual-spec Streamable HTTP /mcp and /mcp/sponsorus calls (2026-07-28 + 2025-06-18)", async () => {
  const app = createWorkerApp(distSponsors, distStats, distKarma);
  const disc = await app.fetch(new Request("https://sponsorus.example.com/mcp/sponsorus"));
  assert.equal(disc.status, 200);
  const discJson = (await disc.json()) as { id: string; protocols: string[] };
  assert.equal(discJson.id, "io.github.Colorado-Startups/sponsorus");
  assert.ok(discJson.protocols.includes("2026-07-28"));
  assert.ok(discJson.protocols.includes("2025-06-18"));

  const discoverRpc = await app.fetch(
    new Request("https://sponsorus.example.com/mcp/sponsorus", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "server/discover" }),
    }),
  );
  assert.equal(discoverRpc.status, 200);
  const discoverBody = (await discoverRpc.json()) as { result: { supportedVersions: string[] } };
  assert.ok(discoverBody.result.supportedVersions.includes("2026-07-28"));

  const rpc = await app.fetch(
    new Request("https://sponsorus.example.com/mcp", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ jsonrpc: "2.0", id: 2, method: "tools/list" }),
    }),
  );
  assert.equal(rpc.status, 200);
  const rpcBody = (await rpc.json()) as { result: { tools: unknown[] } };
  assert.equal(rpcBody.result.tools.length, 5);
});

test("tier rubric, 24-month decay, XSS guard, and redacted scheduled() behave correctly", async () => {
  assert.equal(tierForScore(4.6).id, "peak-backer");
  assert.equal(tierForScore(2.2).id, "rocky-path");
  assert.equal(recencyDecayWeight(24), 0.5);
  assert.equal(isTierPublic(tierForScore(4.6), 4), false);
  assert.equal(isTierPublic(tierForScore(4.6), 5), true);
  assert.equal(isTierPublic(tierForScore(2.2), 10, "top-public"), false);
  assert.equal(isTierPublic(tierForScore(2.2), 10, "full-public"), true);

  const app = createWorkerApp(
    {
      edition: "2026-directory",
      kind: "honorees",
      sponsors: [
        {
          id: "xss-sponsor",
          name: "Unsafe Test",
          website: "javascript:alert(1)",
          hq_city: "Denver",
          region: "photon-mountain",
          sponsor_type: "service-provider",
          support_types: ["event-backing"],
          description: "Test entry.",
          sources: ["https://sponsor.example.com/"],
        },
      ],
    },
    {
      edition: "2026-directory",
      sponsor_count: 1,
      regions: { "photon-mountain": 1 },
      sponsor_types: { "service-provider": 1 },
    },
    distKarma,
  );

  const html = await (await app.fetch(new Request("https://sponsorus.example.com/"))).text();
  assert.ok(!html.includes("javascript:alert(1)"));

  const badRpc = await app.fetch(
    new Request("https://sponsorus.example.com/mcp", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: "null",
    }),
  );
  assert.equal(badRpc.status, 200);
  assert.equal(((await badRpc.json()) as { error: { code: number } }).error.code, -32600);

  const logs: string[] = [];
  const origLog = console.log;
  console.log = (entry: unknown) => logs.push(String(entry));
  try {
    await app.scheduled(
      { cron: "0 6 * * 1" },
      { REBUILD_WEBHOOK_URL: "https://secret.example.invalid/token/do-not-log" },
    );
  } finally {
    console.log = origLog;
  }
  assert.equal(logs.length, 1);
  assert.ok(!logs[0]!.includes("do-not-log"));
});
