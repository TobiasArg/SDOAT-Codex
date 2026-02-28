import crypto from "node:crypto";

import { EXIT_CODES, TASK_BRANCH_REGEX } from "./constants";
import { SdoatError } from "./errors";

export function isProtectedBranch(branch: string, protectedBranches: string[]): boolean {
  return protectedBranches.includes(branch);
}

export function assertNotProtectedBranch(branch: string, protectedBranches: string[], phase: string): void {
  if (isProtectedBranch(branch, protectedBranches)) {
    throw new SdoatError(
      `Protected branch is not allowed for this operation: ${branch}`,
      EXIT_CODES.INVALID_ARGS,
      phase
    );
  }
}

export function validateTaskBranch(branch: string, phase: string): void {
  if (!TASK_BRANCH_REGEX.test(branch)) {
    throw new SdoatError(
      `Invalid task branch '${branch}'. Expected pattern: ${TASK_BRANCH_REGEX.source}`,
      EXIT_CODES.INVALID_ARGS,
      phase
    );
  }
}

export function generateTaskBranch(taskDescription: string): string {
  const normalized = taskDescription
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
  const tokens = normalized.length > 0 ? normalized.split(/\s+/).filter(Boolean) : [];
  const first = tokens[0] ?? "task";
  const second = tokens[1];
  const hash = crypto.createHash("sha1").update(taskDescription).digest("hex").slice(0, 6);
  const kebab = second ? `${first}-${second}-${hash}` : `${first}-${hash}`;
  const branch = `codex/${kebab}`;
  validateTaskBranch(branch, "branch");
  return branch;
}

export function kebabFromTaskBranch(branch: string): string {
  validateTaskBranch(branch, "branch");
  return branch.split("/")[1] as string;
}

