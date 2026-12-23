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

