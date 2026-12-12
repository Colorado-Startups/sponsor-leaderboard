#!/usr/bin/env node
// Repository text, boundary, vocabulary, and privacy checks with --self-test.
//
//   node tools/checks.ts              check tracked and untracked non-ignored files
//   node tools/checks.ts --self-test  run seeded pass/fail assertions

import { execFileSync } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const DASHES = ["\u2014", "\u2013"] as const;
const EMAIL = /[A-Za-z0-9._%+-]+@([A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,})/g;
const EXAMPLE_DOMAINS = /(^|\.)(example\.(com|org|net)|[a-z0-9-]+\.invalid)$/;
const ELECTION_WORDS = /\b(v[o]t(e|es|ed|ing|er|ers)|b[a]ll[o]ts?|p[o]ll(s|ed|ing)?|el[e]ct(ion|ions)?)\b/i;
const CO_ABBR = /\bCO\b/;

const PRIVATE_NAMES = new Set([
  "accounts.registry.json",
  "llc-restart.json",
  "keys.toml",
  "signins.toml",
  "recommendations.md",
  "no-promote.json",
]);

const PRIVATE_DIRS = new Set([
  "local",
  "credit-applications",
  "applications",
  "partners",
  "contracts",
  "invoices",
]);

const PROSE_FILES = /\.(md|html|txt)$/i;

class CannotCheck extends Error {}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function files(root: string): string[] {
  if (existsSync(join(root, ".git"))) {
    try {
      const stdout = execFileSync(
        "git",
        ["-C", root, "ls-files", "-z", "--cached", "--others", "--exclude-standard"],
        { encoding: "utf8" },
      );
      return stdout.split("\0").filter(Boolean);
    } catch {
      throw new CannotCheck("git ls-files failed");
    }
  }

  const found: string[] = [];
  function walk(dir: string): void {
    for (const entry of readdirSync(dir)) {
      const full = join(dir, entry);
      const st = statSync(full);
      if (st.isDirectory()) {
        walk(full);
      } else {
        found.push(relative(root, full).replace(/\\/g, "/"));
      }
    }
  }
  walk(root);
  return found;
}

function privateKeys(node: unknown, where: string): string[] {
  const out: string[] = [];
  if (isPlainObject(node)) {
    for (const [k, v] of Object.entries(node)) {
      if (k.startsWith("cs_") || k === "evidence" || k === "raw_contract") {
        out.push(`${where}.${k}`);
      }
      out.push(...privateKeys(v, `${where}.${k}`));
    }
  } else if (Array.isArray(node)) {
    for (let i = 0; i < node.length; i += 1) {
      out.push(...privateKeys(node[i], `${where}[${i}]`));
    }
  }
  return out;
}

export function check(root: string): string[] {
  const out: string[] = [];
  for (const rel of files(root)) {
    const parts = rel.split("/");
    const base = parts[parts.length - 1] ?? "";
    const parentDirs = parts.slice(0, -1);
    if (PRIVATE_NAMES.has(base) || parentDirs.some((dir) => PRIVATE_DIRS.has(dir))) {
      out.push(`private: ${rel} is a path that stays in the private repository`);
    }
    const filePath = join(root, rel);
    if (!existsSync(filePath) || !statSync(filePath).isFile()) {
      continue;
    }
    const raw = readFileSync(filePath);
    if (raw.subarray(0, 8000).includes(0)) {
      continue;
    }
    const text = raw.toString("utf8");
    if (rel.endsWith(".json")) {
      try {
        const doc: unknown = JSON.parse(text);
        for (const k of privateKeys(doc, "$")) {
          out.push(`private: ${rel} has the key ${k}`);
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        out.push(`json: ${rel} does not parse (${msg})`);
      }
    }
    const lines = text.split(/\r?\n/);
    for (let idx = 0; idx < lines.length; idx += 1) {
      const line = lines[idx] ?? "";
      const lineNum = idx + 1;
      if (DASHES.some((d) => line.includes(d))) {
        out.push(`dash: ${rel}:${lineNum} has an em or en dash; use a comma, semicolon, period or parentheses`);
      }
      for (const match of line.matchAll(EMAIL)) {
        const domain = (match[1] ?? "").toLowerCase();
        if (!EXAMPLE_DOMAINS.test(domain)) {
          out.push(`email: ${rel}:${lineNum} has an email address; contact data stays out of git`);
        }
      }
      if (PROSE_FILES.test(rel)) {
        if (ELECTION_WORDS.test(line)) {
          out.push(`vocab: ${rel}:${lineNum} uses election terminology; use rate, rating, rater, or nominate`);
        }
        if (CO_ABBR.test(line)) {
          out.push(`state: ${rel}:${lineNum} uses two-letter state abbreviation; spell out Colorado in prose`);
        }
      }
    }
  }
  return out;
}

export function selfTest(): number {
  const cases: ReadonlyArray<readonly [string, Readonly<Record<string, string>>, string | null]> = [
    ["a clean tree passes", { "README.md": "Colorado Sponsor Leaderboard.\n", "a.json": '{"x": 1}\n' }, null],
    ["an em dash is found", { "README.md": "one \u2014 two\n" }, "dash"],
    ["an en dash is found", { "README.md": "one \u2013 two\n" }, "dash"],
    ["an email address is found", { "README.md": `write to someone${"@"}company.co\n` }, "email"],
    ["an example.com address is allowed", { "README.md": "a@example.com and b@test.invalid\n" }, null],
    ["JSON that does not parse is found", { "a.json": "{nope\n" }, "json"],
    ["a cs_ key is found", { "a.json": '{"rows": [{"id": "x", "cs_status": "open"}]}\n' }, "private"],
    ["an evidence key is found, nested", { "a.json": '{"rows": [{"t": {"evidence": []}}]}\n' }, "private"],
    ["a raw_contract key is found", { "a.json": '{"raw_contract": "secret"}\n' }, "private"],
    ["a key that only contains cs_ passes", { "a.json": '{"docs_url": "x"}\n' }, null],
    ["a private file name is found", { "catalog/keys.toml": "x\n" }, "private"],
    ["a private contracts folder is found", { "contracts/sponsor.md": "draft\n" }, "private"],
    ["a local/ folder is found", { "local/notes.md": "x\n" }, "private"],
    ["an election word in prose is found", { "README.md": `Cast your ${"v" + "o" + "t" + "e"} now.\n` }, "vocab"],
    ["CO abbreviation in prose is found", { "README.md": `Headquartered in Denver, ${"C" + "O"}.\n` }, "state"],
    ["CO abbreviation in JSON is allowed", { "a.json": `{"state": "${"C" + "O"}"}\n` }, null],
    ["a binary file is skipped", { "logo.png": "\0\u2014" }, null],
  ];

  let bad = 0;
  for (const [name, tree, want] of cases) {
    const dir = mkdtempSync(join(tmpdir(), "checks-self-test-"));
    let found: string[];
    try {
      for (const [rel, text] of Object.entries(tree)) {
        const target = join(dir, rel);
        mkdirSync(dirname(target), { recursive: true });
        writeFileSync(target, text, "utf8");
      }
      found = check(dir);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
    const ok = want === null ? found.length === 0 : found.length > 0 && found.every((f) => f.startsWith(`${want}:`));
    if (!ok) bad += 1;
    console.log(`self-test: ${ok ? "ok   " : "WRONG"} ${name}${ok ? "" : ` (found ${JSON.stringify(found)})`}`);
  }
  console.log(`self-test: ${cases.length - bad} of ${cases.length} cases behave`);
  return bad > 0 ? 1 : 0;
}

function main(argv: string[]): number {
  try {
    if (argv.length === 1 && argv[0] === "--self-test") {
      return selfTest();
    }
    if (argv.length > 0) {
      console.log("usage: node tools/checks.ts [--self-test]");
      return 2;
    }
    const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
    const out = check(root);
    for (const line of out) {
      console.log(`checks: ${line}`);
    }
    console.log(out.length === 0 ? "checks: clean" : `checks: ${out.length} finding(s)`);
    return out.length > 0 ? 1 : 0;
  } catch (err) {
    if (err instanceof CannotCheck) {
      console.log(`checks: could not check: ${err.message} (infrastructure, not a finding)`);
      return 2;
    }
    throw err;
  }
}

const isEntrypoint =
  typeof process.argv[1] === "string" && resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isEntrypoint) {
  process.exit(main(process.argv.slice(2)));
}
