import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";

import { EXIT_CODES } from "./constants";
import { SdoatError } from "./errors";
import { writeJsonAtomic } from "./paths";
import type { CodexPaths, RunContext, RunState } from "./types";

export function createRunState(context: RunContext, lockFile: string): RunState {
  const now = new Date().toISOString();
  const runId = crypto.randomUUID();
  return {
    version: 1,
    run_id: runId,
    created_at: now,
    updated_at: now,
    lock_file: lockFile,
    phases: {
      preflight_ok: true,
      merge_ok: false,
      push_ok: false,
      git_cleanup_ok: false,
      sessions_archived_ok: false,
      sessions_purged_ok: false,
      finalize_ok: false
    },
    context,
    manifest: [],
    summary: {
      files_purged: 0,
      ui_removal_status: "pending",
      restart_required: false
    }
  };
}

export function runStatePath(paths: CodexPaths, runId: string): string {
  return path.join(paths.runStateDir, `${runId}.json`);
}

export function saveRunState(filePath: string, runState: RunState): void {
  runState.updated_at = new Date().toISOString();
  writeJsonAtomic(filePath, runState);
}

export function loadRunState(filePath: string): RunState {
  if (!fs.existsSync(filePath)) {
    throw new SdoatError(`Run state file not found: ${filePath}`, EXIT_CODES.INVALID_ARGS, "run-state");
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(fs.readFileSync(filePath, "utf8"));
  } catch (error) {
    throw new SdoatError(
      `Failed to parse run state: ${error instanceof Error ? error.message : String(error)}`,
      EXIT_CODES.INVALID_ARGS,
      "run-state"
    );
  }
  return validateRunState(parsed);
}

function validateRunState(input: unknown): RunState {
  if (!input || typeof input !== "object") {
    throw new SdoatError("Run state must be an object.", EXIT_CODES.INVALID_ARGS, "run-state");
  }
  const state = input as Partial<RunState>;
  if (!state.run_id || typeof state.run_id !== "string") {
    throw new SdoatError("Run state missing run_id.", EXIT_CODES.INVALID_ARGS, "run-state");
  }
  if (!state.context || typeof state.context !== "object") {
    throw new SdoatError("Run state missing context.", EXIT_CODES.INVALID_ARGS, "run-state");
  }
  if (!state.phases || typeof state.phases !== "object") {
    throw new SdoatError("Run state missing phases.", EXIT_CODES.INVALID_ARGS, "run-state");
  }
  return state as RunState;
}

