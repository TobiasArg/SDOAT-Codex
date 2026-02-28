import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

import { loadConfig } from "../../src/config";
import { SdoatError } from "../../src/errors";
import { Logger } from "../../src/logger";
import { ensureRuntimeDirs, resolveCodexPaths } from "../../src/preflight";
import { runTaskMergeClean } from "../../src/commands/taskMergeClean";
import { runTaskStart } from "../../src/commands/taskStart";
import { run, runAllowFailure, initGitFixture, setupCodexHome } from "./helpers";

test("task-merge-clean merges, pushes, and removes validated worktree/branch", () => {
  const fixture = initGitFixture();
  setupCodexHome(fixture.root);
  const original = process.env.CODEX_HOME;
  process.env.CODEX_HOME = path.join(fixture.root, "codex");
  try {
    const paths = resolveCodexPaths();
    ensureRuntimeDirs(paths);
    const config = loadConfig();
    const logger = new Logger({ jsonMode: true });
    const start = runTaskStart(
      {
        repoRoot: fixture.repo,
        parentBranch: "dev",
        taskDescription: "Update readme lifecycle"
      },
      config,
      paths,
      logger
    );

    fs.appendFileSync(path.join(start.worktree_path, "README.md"), "task-change\n", "utf8");

    const summary = runTaskMergeClean(
      {
        worktreePath: start.worktree_path,
        testCommands: []
      },
      config,
      paths,
      logger
    );
    assert.equal(summary.exit_code, 0);
    assert.equal(fs.existsSync(start.worktree_path), false);
    assert.notEqual(runAllowFailure("git", ["show-ref", "--verify", `refs/heads/${start.branch}`], fixture.repo), 0);

    run("git", ["checkout", "dev"], fixture.repo);
    const content = fs.readFileSync(path.join(fixture.repo, "README.md"), "utf8");
    assert.match(content, /task-change/);
  } finally {
    if (original === undefined) {
      delete process.env.CODEX_HOME;
    } else {
      process.env.CODEX_HOME = original;
    }
  }
});

test("task-merge-clean on remote failure preserves branch and worktree", () => {
  const fixture = initGitFixture();
  setupCodexHome(fixture.root);
  const original = process.env.CODEX_HOME;
  process.env.CODEX_HOME = path.join(fixture.root, "codex");
  try {
    const paths = resolveCodexPaths();
    ensureRuntimeDirs(paths);
    const config = loadConfig();
    config.git.remote = "missing-remote";
    const logger = new Logger({ jsonMode: true });
    const start = runTaskStart(
      {
        repoRoot: fixture.repo,
        parentBranch: "dev",
        taskDescription: "Break remote case"
      },
      loadConfig(),
      paths,
      logger
    );
    fs.appendFileSync(path.join(start.worktree_path, "README.md"), "task-change\n", "utf8");

    let caught: SdoatError | null = null;
    try {
      runTaskMergeClean(
        {
          worktreePath: start.worktree_path,
          testCommands: []
        },
        config,
        paths,
        logger
      );
    } catch (error) {
      if (error instanceof SdoatError) {
        caught = error;
      } else {
        throw error;
      }
    }

    assert.ok(caught);
    assert.equal(caught?.exitCode, 5);
    assert.equal(fs.existsSync(start.worktree_path), true);
    assert.equal(runAllowFailure("git", ["show-ref", "--verify", `refs/heads/${start.branch}`], fixture.repo), 0);
  } finally {
    if (original === undefined) {
      delete process.env.CODEX_HOME;
    } else {
      process.env.CODEX_HOME = original;
    }
  }
});
