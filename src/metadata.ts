import fs from "node:fs";
import path from "node:path";

import { EXIT_CODES } from "./constants";
import { SdoatError } from "./errors";
import { assertAbsolute, writeJsonAtomic } from "./paths";
import { normalizeOptionalThreadId } from "./threadId";
import type { TaskMetadata } from "./types";

export const TASK_META_FILENAME = ".codex-task.json";

export function writeTaskMetadata(worktreePath: string, metadata: TaskMetadata): string {
  const metaPath = path.join(worktreePath, TASK_META_FILENAME);
  writeJsonAtomic(metaPath, metadata);
  return metaPath;
}

export function readTaskMetadataFromMetaFile(metaFilePath: string): TaskMetadata {
  assertAbsolute(metaFilePath, "metadata", "meta-file");
  const phase = "metadata";
  if (!fs.existsSync(metaFilePath)) {
    throw new SdoatError(`Metadata file not found: ${metaFilePath}`, EXIT_CODES.INVALID_ARGS, phase);
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(fs.readFileSync(metaFilePath, "utf8"));
  } catch (error) {
    throw new SdoatError(
      `Failed to parse metadata file: ${error instanceof Error ? error.message : String(error)}`,
      EXIT_CODES.INVALID_ARGS,
      phase
    );
  }
  return validateTaskMetadata(parsed, phase);
}

export function readTaskMetadataFromWorktree(worktreePath: string): TaskMetadata {
  assertAbsolute(worktreePath, "metadata", "worktree-path");
  const metaPath = path.join(worktreePath, TASK_META_FILENAME);
  return readTaskMetadataFromMetaFile(metaPath);
}

function validateTaskMetadata(input: unknown, phase: string): TaskMetadata {
  if (!input || typeof input !== "object") {
    throw new SdoatError("Metadata must be a JSON object.", EXIT_CODES.INVALID_ARGS, phase);
  }
  const obj = input as Partial<TaskMetadata>;
  const required = ["branch", "parent", "repo_root", "worktree_path", "created_at", "task_description"] as const;
  for (const key of required) {
    if (!obj[key] || typeof obj[key] !== "string") {
      throw new SdoatError(`Metadata is missing required field: ${key}`, EXIT_CODES.INVALID_ARGS, phase);
    }
  }
  if (obj.thread_id !== null && obj.thread_id !== undefined && typeof obj.thread_id !== "string") {
    throw new SdoatError("Metadata thread_id must be string or null.", EXIT_CODES.INVALID_ARGS, phase);
  }
  const normalizedThreadId = normalizeOptionalThreadId((obj.thread_id ?? null) as string | null, phase);
  return {
    branch: obj.branch as string,
    parent: obj.parent as string,
    repo_root: obj.repo_root as string,
    worktree_path: obj.worktree_path as string,
    thread_id: normalizedThreadId,
    created_at: obj.created_at as string,
    task_description: obj.task_description as string
  };
}
