import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

import { loadConfig } from "../../src/config";
import { Logger } from "../../src/logger";
import { ensureRuntimeDirs, resolveCodexPaths } from "../../src/preflight";
import { runTaskStart } from "../../src/commands/taskStart";
import { TASK_BRANCH_REGEX } from "../../src/constants";
import { initGitFixture, setupCodexHome } from "./helpers";

test("task-start creates worktree and metadata", () => {
  const fixture = initGitFixture();
  setupCodexHome(fixture.root);
  const original = process.env.CODEX_HOME;
  process.env.CODEX_HOME = path.join(fixture.root, "codex");
  try {
    const paths = resolveCodexPaths();
    ensureRuntimeDirs(paths);
    const config = loadConfig();
    const logger = new Logger({ jsonMode: true });
    const summary = runTaskStart(
      {
        repoRoot: fixture.repo,
        parentBranch: "dev",
        taskDescription: "Add autonomous cleanup"
      },
      config,
      paths,
      logger
    );

    assert.match(summary.branch, TASK_BRANCH_REGEX);
    assert.equal(summary.parent, "dev");
    assert.ok(fs.existsSync(summary.worktree_path));
    assert.ok(fs.existsSync(path.join(summary.worktree_path, ".codex-task.json")));
  } finally {
    if (original === undefined) {
      delete process.env.CODEX_HOME;
    } else {
      process.env.CODEX_HOME = original;
    }
  }
});

