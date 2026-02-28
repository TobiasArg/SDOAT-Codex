import fs from "node:fs";
import path from "node:path";

import { EXIT_CODES, LOCKFILE_NAMES, TEXT_SOURCE_EXTENSIONS } from "./constants";
import { runGit } from "./git";
import type { Logger } from "./logger";

type Resolution = "ours" | "theirs";

export function resolveMergeConflicts(repoRoot: string, conflictFiles: string[], logger: Logger): void {
  for (const filePath of conflictFiles) {
    const resolution = chooseResolution(repoRoot, filePath);
    logger.info("merge", "resolve_conflict", { file: filePath, resolution });
    runGit(repoRoot, ["checkout", `--${resolution}`, "--", filePath], {
      phase: "merge",
      errorCode: EXIT_CODES.MERGE_OR_PUSH_FAILURE
    });
    runGit(repoRoot, ["add", "--", filePath], {
      phase: "merge",
      errorCode: EXIT_CODES.MERGE_OR_PUSH_FAILURE
    });
  }
}

export function chooseResolution(repoRoot: string, relativePath: string): Resolution {
  const filename = path.basename(relativePath);
  if (LOCKFILE_NAMES.has(filename)) {
    return "ours";
  }
  const absolutePath = path.join(repoRoot, relativePath);
  if (isBinaryFile(absolutePath)) {
    return "ours";
  }
  const extension = path.extname(relativePath).toLowerCase();
  if (TEXT_SOURCE_EXTENSIONS.has(extension)) {
    return "theirs";
  }
  return "theirs";
}

export function hasConflictMarkers(filePath: string): boolean {
  if (!fs.existsSync(filePath)) {
    return false;
  }
  const buffer = fs.readFileSync(filePath);
  if (looksBinary(buffer)) {
    return false;
  }
  const content = buffer.toString("utf8");
  return content.includes("<<<<<<<") || content.includes("=======") || content.includes(">>>>>>>");
}

function isBinaryFile(filePath: string): boolean {
  if (!fs.existsSync(filePath)) {
    return false;
  }
  const buffer = fs.readFileSync(filePath);
  return looksBinary(buffer);
}

function looksBinary(buffer: Buffer): boolean {
  const sampleLength = Math.min(buffer.length, 2048);
  for (let index = 0; index < sampleLength; index += 1) {
    if (buffer[index] === 0) {
      return true;
    }
  }
  return false;
}
