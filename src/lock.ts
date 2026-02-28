import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";

import { EXIT_CODES } from "./constants";
import { SdoatError } from "./errors";
import type { CodexPaths } from "./types";

interface LockInfo {
  run_id: string;
  repo_root: string;
  branch: string;
  pid: number;
  created_at: string;
}

export function lockFilePath(paths: CodexPaths, repoRoot: string, branch: string): string {
  const hash = crypto.createHash("sha256").update(`${repoRoot}|${branch}`).digest("hex");
  return path.join(paths.locksDir, `${hash}.lock`);
}

export function acquireLock(paths: CodexPaths, repoRoot: string, branch: string, runId: string): string {
  const phase = "lock";
  fs.mkdirSync(paths.locksDir, { recursive: true });
  const filePath = lockFilePath(paths, repoRoot, branch);
  const payload: LockInfo = {
    run_id: runId,
    repo_root: repoRoot,
    branch,
    pid: process.pid,
    created_at: new Date().toISOString()
  };

  try {
    const fd = fs.openSync(filePath, "wx");
    fs.writeFileSync(fd, `${JSON.stringify(payload)}\n`, "utf8");
    fs.closeSync(fd);
    return filePath;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "EEXIST") {
      throw new SdoatError(
        `Failed to acquire lock: ${error instanceof Error ? error.message : String(error)}`,
        EXIT_CODES.CLEANUP_INTERRUPTED,
        phase
      );
    }
  }

  const existing = readLock(filePath);
  if (existing?.run_id === runId) {
    return filePath;
  }
  throw new SdoatError(
    `Lock already held by run ${existing?.run_id ?? "unknown"}. Resume that run instead.`,
    EXIT_CODES.CLEANUP_INTERRUPTED,
    phase,
    { lock_file: filePath, existing }
  );
}

export function releaseLock(lockPath: string): void {
  if (fs.existsSync(lockPath)) {
    fs.unlinkSync(lockPath);
  }
}

function readLock(lockPath: string): LockInfo | null {
  if (!fs.existsSync(lockPath)) {
    return null;
  }
  try {
    const raw = fs.readFileSync(lockPath, "utf8").trim();
    if (!raw) {
      return null;
    }
    return JSON.parse(raw) as LockInfo;
  } catch {
    return null;
  }
}

