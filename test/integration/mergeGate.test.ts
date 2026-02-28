import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

import { loadConfig } from "../../src/config";
import { SdoatError } from "../../src/errors";
import { Logger } from "../../src/logger";
import { ensureRuntimeDirs, resolveCodexPaths } from "../../src/preflight";
import { createRunState, runStatePath, saveRunState } from "../../src/runState";
import { performSelfDestruction } from "../../src/selfDestruct";
import { run, initGitFixture, setupCodexHome } from "./helpers";

test("merge gate failure prevents destructive cleanup", () => {
  const fixture = initGitFixture();
  setupCodexHome(fixture.root);
  const original = process.env.CODEX_HOME;
  process.env.CODEX_HOME = path.join(fixture.root, "codex");
  try {
    const paths = resolveCodexPaths();
    ensureRuntimeDirs(paths);
    const config = loadConfig();
    const logger = new Logger({ jsonMode: true });

    const taskBranch = "codex/gate-check-a1b2c3";
    run("git", ["branch", taskBranch, "dev"], fixture.repo);
    const worktreePath = path.join(paths.worktreesDir, "gate-check-a1b2c3", path.basename(fixture.repo));
    fs.mkdirSync(path.dirname(worktreePath), { recursive: true });
    run("git", ["worktree", "add", worktreePath, taskBranch], fixture.repo);
    fs.writeFileSync(path.join(worktreePath, "gate.txt"), "needs merge\n", "utf8");
    run("git", ["add", "gate.txt"], worktreePath);
    run("git", ["commit", "-m", "gate branch change"], worktreePath);

    const state = createRunState(
      {
        codex_home: paths.codexHome,
        repo_root: fixture.repo,
        worktree_path: worktreePath,
        task_branch: taskBranch,
        parent_branch: "dev",
        thread_id: null,
        remote: "origin",
        ui_hook_cmd: null,
        test_commands: []
      },
      ""
    );
    state.phases.merge_ok = true;
    state.phases.push_ok = true;
    const runFile = runStatePath(paths, state.run_id);
    saveRunState(runFile, state);

    let caught: SdoatError | null = null;
    try {
      performSelfDestruction(paths, config, runFile, logger);
    } catch (error) {
      if (error instanceof SdoatError) {
        caught = error;
      } else {
        throw error;
      }
    }
    assert.ok(caught);
    assert.equal(caught?.exitCode, 4);
    assert.equal(fs.existsSync(worktreePath), true);
  } finally {
    if (original === undefined) {
      delete process.env.CODEX_HOME;
    } else {
      process.env.CODEX_HOME = original;
    }
  }
});

