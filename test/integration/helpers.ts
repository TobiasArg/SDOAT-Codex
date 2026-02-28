import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

import { EXIT_CODES } from "../../src/constants";
import { SdoatError } from "../../src/errors";
import type { CodexPaths } from "../../src/types";

export function run(cmd: string, args: string[], cwd: string): string {
  const result = spawnSync(cmd, args, { cwd, encoding: "utf8" });
  if ((result.status ?? 1) !== 0) {
    throw new SdoatError(
      `${cmd} ${args.join(" ")} failed: ${result.stderr || result.stdout}`,
      EXIT_CODES.CLEANUP_INTERRUPTED,
      "test"
    );
  }
  return (result.stdout ?? "").trim();
}

export function runAllowFailure(cmd: string, args: string[], cwd: string): number {
  const result = spawnSync(cmd, args, { cwd, encoding: "utf8" });
  return result.status ?? 1;
}

export function initGitFixture(): { root: string; remote: string; repo: string } {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "sdoat-int-"));
  const remote = path.join(root, "remote.git");
  const repo = path.join(root, "repo");

  run("git", ["init", "--bare", remote], root);
  run("git", ["clone", remote, repo], root);
  run("git", ["config", "user.email", "sdoat@example.com"], repo);
  run("git", ["config", "user.name", "SDOAT Bot"], repo);

  fs.writeFileSync(path.join(repo, "README.md"), "initial\n", "utf8");
  run("git", ["add", "README.md"], repo);
  run("git", ["commit", "-m", "init"], repo);
  run("git", ["branch", "-M", "dev"], repo);
  run("git", ["push", "-u", "origin", "dev"], repo);

  return { root, remote, repo };
}

export function setupCodexHome(root: string): CodexPaths {
  const codexHome = path.join(root, "codex");
  const paths: CodexPaths = {
    codexHome,
    sessionsDir: path.join(codexHome, "sessions"),
    archivedSessionsDir: path.join(codexHome, "archived_sessions"),
    worktreesDir: path.join(codexHome, "worktrees"),
    tmpDir: path.join(codexHome, "tmp"),
    locksDir: path.join(codexHome, "tmp", "locks"),
    runStateDir: path.join(codexHome, "tmp", "self_destruction_runs"),
    skillsDir: path.join(codexHome, "skills")
  };
  fs.mkdirSync(paths.sessionsDir, { recursive: true });
  fs.mkdirSync(paths.archivedSessionsDir, { recursive: true });
  fs.mkdirSync(paths.worktreesDir, { recursive: true });
  fs.mkdirSync(paths.tmpDir, { recursive: true });
  return paths;
}

