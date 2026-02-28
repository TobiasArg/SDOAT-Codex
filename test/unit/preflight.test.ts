import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

import { resolveCodexPaths } from "../../src/preflight";

test("resolveCodexPaths uses CODEX_HOME and validates structure", () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "sdoat-preflight-"));
  fs.mkdirSync(path.join(root, "sessions"), { recursive: true });
  fs.mkdirSync(path.join(root, "worktrees"), { recursive: true });

  const original = process.env.CODEX_HOME;
  process.env.CODEX_HOME = root;
  try {
    const resolved = resolveCodexPaths();
    assert.equal(resolved.codexHome, fs.realpathSync(root));
    assert.equal(resolved.worktreesDir, path.join(fs.realpathSync(root), "worktrees"));
  } finally {
    if (original === undefined) {
      delete process.env.CODEX_HOME;
    } else {
      process.env.CODEX_HOME = original;
    }
  }
});

