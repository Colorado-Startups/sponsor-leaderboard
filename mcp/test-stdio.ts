#!/usr/bin/env node
// Stdio integration tests for Sponsorus dual-spec MCP (2026-07-28 + 2025-06-18).
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";

const REGION_SLUGS = [
  "photon-mountain",
  "fluxon-ridge",
  "plasma-prairie",
  "neuron-basin",
  "graviton-upland",
  "therma-mesa",
  "zeolite-plateau",
  "elsewhere",
] as const;

interface JsonRpcReply {
  jsonrpc: string;
  id: number | null;
  result?: {
    isError?: boolean;
    protocolVersion?: string;
    supportedVersions?: string[];
    instructions?: string;
    serverInfo?: { id: string; name: string; version: string; description: string };
    tools?: Array<{
      name: string;
      description: string;
      inputSchema: { properties: { region?: { enum: string[] } } };
    }>;
    content?: Array<{ type: string; text: string }>;
  };
  error?: { code: number; message: string };
}

interface Waiter {
  resolve: (msg: JsonRpcReply | JsonRpcReply[]) => void;
  reject: (err: Error) => void;
  timer: ReturnType<typeof setTimeout>;
}

function startServer(serverPath = "mcp/stdio-server.ts") {
  const child = spawn(process.execPath, [serverPath], {
    stdio: ["pipe", "pipe", "pipe"],
  });
  const replies = new Map<number, Waiter>();
  let buffer = "";
  let stderr = "";
  let exitError: Error | null = null;
  let id = 0;

  const failPending = (reason: string) => {
    if (!exitError) exitError = new Error(reason);
    for (const [key, waiter] of replies) {
      clearTimeout(waiter.timer);
      replies.delete(key);
      waiter.reject(exitError);
    }
  };

  child.stderr.setEncoding("utf8");
  child.stderr.on("data", (chunk: string) => {
    stderr += chunk;
  });

  child.stdout.setEncoding("utf8");
  child.stdout.on("data", (chunk: string) => {
    buffer += chunk;
    while (buffer.includes("\n")) {
      const pos = buffer.indexOf("\n");
      const line = buffer.slice(0, pos);
      buffer = buffer.slice(pos + 1);
      if (!line.trim()) continue;
      const msg = JSON.parse(line) as JsonRpcReply | JsonRpcReply[];
      const key = Array.isArray(msg) ? msg[0]?.id : msg.id;
      if (typeof key === "number") {
        const waiter = replies.get(key);
        if (waiter) {
          clearTimeout(waiter.timer);
          replies.delete(key);
          waiter.resolve(msg);
        }
      }
    }
  });

  child.on("error", (err: Error) => {
    failPending(`stdio server failed to spawn: ${err.message}`);
  });

  child.on("exit", (code: number | null, signal: NodeJS.Signals | null) => {
    const detail = stderr.trim();
    failPending(
      `stdio server exited early (code=${code ?? "null"}, signal=${signal ?? "none"})${detail ? `: ${detail}` : ""}`,
    );
  });

  function request(method: string, params: Record<string, unknown> = {}): Promise<JsonRpcReply> {
    if (exitError) return Promise.reject(exitError);
    return new Promise((resolve, reject) => {
      const key = ++id;
      const timer = setTimeout(() => {
        replies.delete(key);
        reject(new Error(`timeout waiting for ${method}`));
      }, 5000);
      replies.set(key, { resolve: resolve as (msg: JsonRpcReply | JsonRpcReply[]) => void, reject, timer });
      child.stdin.write(`${JSON.stringify({ jsonrpc: "2.0", id: key, method, params })}\n`);
    });
  }

  function sendNotification(method: string): void {
    child.stdin.write(`${JSON.stringify({ jsonrpc: "2.0", method })}\n`);
  }

  async function close(): Promise<void> {
    child.stdin.end();
    await new Promise<void>((resolve) => child.once("exit", () => resolve()));
  }

  return { request, sendNotification, close };
}

test("Sponsorus dual-spec MCP stdio handles 2026-07-28 server/discover, 2025-06-18 initialize, and all 5 tools", async () => {
  const srv = startServer();
  try {
    const disc = await srv.request("server/discover");
    assert.ok(disc.result?.supportedVersions?.includes("2026-07-28"));
    assert.ok(disc.result?.supportedVersions?.includes("2025-06-18"));
    assert.equal(disc.result?.serverInfo?.id, "io.github.Colorado-Startups/sponsorus");
    assert.match(disc.result?.instructions ?? "", /Sponsorus is a Hero Agent run by Colorado Startups\. It is read-only, powered by AI/);

    const init = await srv.request("initialize", { protocolVersion: "2025-06-18" });
    assert.equal(init.result?.protocolVersion, "2025-06-18");
    assert.equal(init.result?.serverInfo?.name, "sponsorus");
    assert.match(init.result?.serverInfo?.description ?? "", /Sponsorus is a Hero Agent run by Colorado Startups\. It is read-only, powered by AI/);

    srv.sendNotification("notifications/initialized");

    const listed = await srv.request("tools/list");
    assert.equal(listed.result?.tools?.length, 5);
    const searchTool = listed.result?.tools?.find((t) => t.name === "search_sponsors");
    assert.deepEqual(searchTool?.inputSchema.properties.region?.enum, [...REGION_SLUGS]);

    const searchRes = await srv.request("tools/call", {
      name: "search_sponsors",
      arguments: { region: "photon-mountain" },
    });
    const searchPayload = JSON.parse(searchRes.result?.content?.[0]?.text ?? "{}") as {
      disclosure: string;
      core_register_ui: boolean;
      count: number;
      sponsors: Array<{ id: string }>;
    };
    assert.equal(searchPayload.disclosure, "Sponsorus is a Hero Agent run by Colorado Startups. It is read-only, powered by AI, can make mistakes, and answers only from Colorado Sponsor Leaderboard data.");
    assert.equal(searchPayload.core_register_ui, true);
    assert.ok(searchPayload.count >= 4);

    const dollarsRes = await srv.request("tools/call", {
      name: "top_community_sponsors",
      arguments: {},
    });
    const dollarsPayload = JSON.parse(dollarsRes.result?.content?.[0]?.text ?? "{}") as {
      status: string;
      entries: unknown[];
    };
    assert.equal(dollarsPayload.status, "unavailable");
    assert.deepEqual(dollarsPayload.entries, []);

    const karmaRes = await srv.request("tools/call", {
      name: "sponsor_impact_karma",
      arguments: {},
    });
    const karmaPayload = JSON.parse(karmaRes.result?.content?.[0]?.text ?? "{}") as {
      status: string;
      min_ratings: number;
      visibility_mode: string;
    };
    assert.equal(karmaPayload.status, "collecting");
    assert.equal(karmaPayload.min_ratings, 5);
    assert.equal(karmaPayload.visibility_mode, "full-public");

    const profileRes = await srv.request("tools/call", {
      name: "sponsor_profile",
      arguments: { id: "boulder-chamber" },
    });
    const profilePayload = JSON.parse(profileRes.result?.content?.[0]?.text ?? "{}") as {
      disclosure: string;
      core_register_ui: boolean;
      sponsor: { id: string; name: string } | null;
    };
    assert.equal(profilePayload.disclosure, "Sponsorus is a Hero Agent run by Colorado Startups. It is read-only, powered by AI, can make mistakes, and answers only from Colorado Sponsor Leaderboard data.");
    assert.equal(profilePayload.core_register_ui, true);
    assert.equal(profilePayload.sponsor?.id, "boulder-chamber");

    const missingProfileRes = await srv.request("tools/call", {
      name: "sponsor_profile",
      arguments: { id: "nonexistent-sponsor" },
    });
    const missingProfilePayload = JSON.parse(missingProfileRes.result?.content?.[0]?.text ?? "{}") as {
      sponsor: unknown;
    };
    assert.equal(missingProfilePayload.sponsor, null);

    const noIdProfileRes = await srv.request("tools/call", {
      name: "sponsor_profile",
      arguments: {},
    });
    assert.equal(noIdProfileRes.result?.isError, true);

    const quadrantRes = await srv.request("tools/call", {
      name: "sponsor_quadrant_summary",
      arguments: {},
    });
    const quadrantPayload = JSON.parse(quadrantRes.result?.content?.[0]?.text ?? "{}") as {
      disclosure: string;
      edition: string;
      core_register_ui: boolean;
      quadrants: Record<string, number>;
    };
    assert.equal(quadrantPayload.disclosure, "Sponsorus is a Hero Agent run by Colorado Startups. It is read-only, powered by AI, can make mistakes, and answers only from Colorado Sponsor Leaderboard data.");
    assert.equal(quadrantPayload.edition, "2026-directory");
    assert.equal(quadrantPayload.core_register_ui, true);
    assert.ok((quadrantPayload.quadrants["directory-only"] ?? 0) >= 14);

    const badArg = await srv.request("tools/call", {
      name: "search_sponsors",
      arguments: { region: "invalid-region" },
    });
    assert.equal(badArg.result?.isError, true);
  } finally {
    await srv.close();
  }
});

test("Sponsorus fails cleanly when bundle is absent", async () => {
  const emptyDir = mkdtempSync(join(tmpdir(), "sponsorus-missing-"));
  try {
    const child = spawn(process.execPath, ["mcp/stdio-server.ts"], {
      cwd: emptyDir,
      stdio: ["pipe", "pipe", "pipe"],
    });
    const exitCode = await new Promise<number | null>((resolve) => {
      child.on("exit", (code) => resolve(code));
    });
    assert.notEqual(exitCode, 0);
  } finally {
    rmSync(emptyDir, { recursive: true, force: true });
  }
});
