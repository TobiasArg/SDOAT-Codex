import fs from "node:fs";
import os from "node:os";
import path from "node:path";

import { EXIT_CODES } from "./constants";
import { SdoatError } from "./errors";
import type { CodexPaths } from "./types";

export function resolveCodexPaths(): CodexPaths {
  const phase = "preflight";
  const envHome = process.env.CODEX_HOME?.trim();
  const codexHomeCandidate = envHome && envHome.length > 0 ? envHome : path.join(os.homedir(), ".codex");

  if (!codexHomeCandidate) {
    throw new SdoatError("CODEX_HOME resolution produced an empty path.", EXIT_CODES.PREFLIGHT_FAILURE, phase);
  }

  let codexHome: string;
  try {
    codexHome = fs.realpathSync(codexHomeCandidate);
  } catch {
    throw new SdoatError(
      `CODEX_HOME does not exist: ${codexHomeCandidate}`,
      EXIT_CODES.PREFLIGHT_FAILURE,
      phase
    );
  }

  const homeReal = fs.realpathSync(os.homedir());
  if (codexHome === "/" || codexHome === homeReal || !codexHome.trim()) {
    throw new SdoatError(
      `Invalid CODEX_HOME resolved path: ${codexHome}`,
      EXIT_CODES.PREFLIGHT_FAILURE,
      phase
    );
  }

  const stat = fs.statSync(codexHome);
  if (!stat.isDirectory()) {
    throw new SdoatError(`CODEX_HOME is not a directory: ${codexHome}`, EXIT_CODES.PREFLIGHT_FAILURE, phase);
  }

  const sessionsDir = path.join(codexHome, "sessions");
  const archivedSessionsDir = path.join(codexHome, "archived_sessions");
  const worktreesDir = path.join(codexHome, "worktrees");
  const tmpDir = path.join(codexHome, "tmp");
  const locksDir = path.join(tmpDir, "locks");
  const runStateDir = path.join(tmpDir, "self_destruction_runs");
  const skillsDir = path.join(codexHome, "skills");

  const hasExpectedDirectory = [sessionsDir, archivedSessionsDir, worktreesDir].some((candidate) => {
    if (!fs.existsSync(candidate)) {
      return false;
    }
    try {
      return fs.statSync(candidate).isDirectory();
    } catch {
      return false;
    }
  });

  if (!hasExpectedDirectory) {
    throw new SdoatError(
      "CODEX_HOME is missing required directories (sessions, archived_sessions, or worktrees).",
      EXIT_CODES.PREFLIGHT_FAILURE,
      phase
    );
  }

  return {
    codexHome,
    sessionsDir,
    archivedSessionsDir,
    worktreesDir,
    tmpDir,
    locksDir,
    runStateDir,
    skillsDir
  };
}

export function ensureRuntimeDirs(paths: CodexPaths): void {
  fs.mkdirSync(paths.tmpDir, { recursive: true });
  fs.mkdirSync(paths.locksDir, { recursive: true });
  fs.mkdirSync(paths.runStateDir, { recursive: true });
}

