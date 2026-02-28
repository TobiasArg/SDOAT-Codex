import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

import { acquireLock, releaseLock } from "../../src/lock";
import type { CodexPaths } from "../../src/types";

function buildPaths(root: string): CodexPaths {
  return {
    codexHome: root,
    sessionsDir: path.join(root, "sessions"),
    archivedSessionsDir: path.join(root, "archived_sessions"),
    worktreesDir: path.join(root, "worktrees"),
    tmpDir: path.join(root, "tmp"),
    locksDir: path.join(root, "tmp", "locks"),
    runStateDir: path.join(root, "tmp", "self_destruction_runs"),
    skillsDir: path.join(root, "skills")
  };
}

test("acquireLock re-enters with same run id and blocks different run id", () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "sdoat-lock-"));
  const paths = buildPaths(root);
  fs.mkdirSync(paths.locksDir, { recursive: true });

  const first = acquireLock(paths, "/tmp/repo", "codex/test-abcd12", "run-1");
  const second = acquireLock(paths, "/tmp/repo", "codex/test-abcd12", "run-1");
  assert.equal(first, second);
  assert.throws(() => acquireLock(paths, "/tmp/repo", "codex/test-abcd12", "run-2"));
  releaseLock(first);
});

