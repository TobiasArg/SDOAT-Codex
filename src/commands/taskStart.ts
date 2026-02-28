import fs from "node:fs";
import path from "node:path";

import { EXIT_CODES } from "../constants";
import {
  assertNotProtectedBranch,
  generateTaskBranch,
  kebabFromTaskBranch,
  validateTaskBranch
} from "../branch";
import { SdoatError } from "../errors";
import { gitBoolean, runGit } from "../git";
import type { Logger } from "../logger";
import { assertAbsolute } from "../paths";
import { writeTaskMetadata } from "../metadata";
import { normalizeOptionalThreadId } from "../threadId";
import type { CodexPaths, FinalSummary, SdoatConfig, TaskMetadata } from "../types";

interface TaskStartInput {
  repoRoot: string;
  parentBranch: string;
  taskDescription: string;
  taskBranch?: string;
  threadId?: string;
}

export function runTaskStart(
  input: TaskStartInput,
  config: SdoatConfig,
  paths: CodexPaths,
  logger: Logger
): FinalSummary {
  const phase = "task_start";
  assertAbsolute(input.repoRoot, phase, "repo-root");
  if (!fs.existsSync(input.repoRoot) || !fs.statSync(input.repoRoot).isDirectory()) {
    throw new SdoatError(`repo-root does not exist: ${input.repoRoot}`, EXIT_CODES.INVALID_ARGS, phase);
  }
  if (!input.parentBranch?.trim()) {
    throw new SdoatError("parent-branch is required.", EXIT_CODES.INVALID_ARGS, phase);
  }
  if (!input.taskDescription?.trim()) {
    throw new SdoatError("task-description is required.", EXIT_CODES.INVALID_ARGS, phase);
  }

  assertNotProtectedBranch(input.parentBranch, config.git.protected_branches, phase);

  const repoRootReal = fs.realpathSync(input.repoRoot);
  const taskBranch = input.taskBranch ? input.taskBranch.trim() : generateTaskBranch(input.taskDescription);
  validateTaskBranch(taskBranch, phase);
  assertNotProtectedBranch(taskBranch, config.git.protected_branches, phase);
  const normalizedThreadId = normalizeOptionalThreadId(input.threadId ?? null, phase);

  runGit(repoRootReal, ["fetch", config.git.remote, "--prune"], {
    phase,
    errorCode: EXIT_CODES.MERGE_OR_PUSH_FAILURE
  });

  const remoteParentRef = `refs/remotes/${config.git.remote}/${input.parentBranch}`;
  const localParentRef = `refs/heads/${input.parentBranch}`;
  const hasRemoteParent = gitBoolean(repoRootReal, ["show-ref", "--verify", remoteParentRef]);
  const hasLocalParent = gitBoolean(repoRootReal, ["show-ref", "--verify", localParentRef]);

  if (!hasLocalParent && !hasRemoteParent) {
    throw new SdoatError(
      `Parent branch not found locally or on ${config.git.remote}: ${input.parentBranch}`,
      EXIT_CODES.MERGE_OR_PUSH_FAILURE,
      phase
    );
  }

  if (hasLocalParent) {
    runGit(repoRootReal, ["checkout", input.parentBranch], {
      phase,
      errorCode: EXIT_CODES.MERGE_OR_PUSH_FAILURE
    });
  } else {
    runGit(
      repoRootReal,
      ["checkout", "-b", input.parentBranch, "--track", `${config.git.remote}/${input.parentBranch}`],
      {
        phase,
        errorCode: EXIT_CODES.MERGE_OR_PUSH_FAILURE
      }
    );
  }

  if (hasRemoteParent) {
    runGit(repoRootReal, ["merge", "--ff-only", `${config.git.remote}/${input.parentBranch}`], {
      phase,
      errorCode: EXIT_CODES.MERGE_OR_PUSH_FAILURE
    });
  }

  if (gitBoolean(repoRootReal, ["show-ref", "--verify", `refs/heads/${taskBranch}`])) {
    throw new SdoatError(`Task branch already exists: ${taskBranch}`, EXIT_CODES.INVALID_ARGS, phase);
  }

  runGit(repoRootReal, ["branch", taskBranch, input.parentBranch], {
    phase,
    errorCode: EXIT_CODES.MERGE_OR_PUSH_FAILURE
  });

  const repoName = path.basename(repoRootReal);
  const kebab = kebabFromTaskBranch(taskBranch);
  const worktreePath = path.join(paths.worktreesDir, kebab, repoName);
  if (fs.existsSync(worktreePath)) {
    throw new SdoatError(`Worktree already exists: ${worktreePath}`, EXIT_CODES.INVALID_ARGS, phase);
  }
  fs.mkdirSync(path.dirname(worktreePath), { recursive: true });

  runGit(repoRootReal, ["worktree", "add", worktreePath, taskBranch], {
    phase,
    errorCode: EXIT_CODES.MERGE_OR_PUSH_FAILURE
  });

  const metadata: TaskMetadata = {
    branch: taskBranch,
    parent: input.parentBranch,
    repo_root: repoRootReal,
    worktree_path: worktreePath,
    thread_id: normalizedThreadId,
    created_at: new Date().toISOString(),
    task_description: input.taskDescription
  };
  writeTaskMetadata(worktreePath, metadata);

  logger.info(phase, "created", {
    branch: taskBranch,
    parent: input.parentBranch,
    worktree_path: worktreePath
  });

  return {
    branch: taskBranch,
    parent: input.parentBranch,
    worktree_path: worktreePath,
    files_purged: 0,
    ui_removal_status: "pending",
    restart_required: false,
    exit_code: EXIT_CODES.SUCCESS,
    run_id: null
  };
}
