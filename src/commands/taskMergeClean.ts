import fs from "node:fs";
import path from "node:path";

import { EXIT_CODES } from "../constants";
import { assertNotProtectedBranch, validateTaskBranch } from "../branch";
import { resolveMergeConflicts, hasConflictMarkers } from "../conflicts";
import { SdoatError } from "../errors";
import { gitBoolean, runGit, runShell } from "../git";
import { lockFilePath } from "../lock";
import type { Logger } from "../logger";
import { TASK_META_FILENAME, readTaskMetadataFromMetaFile, readTaskMetadataFromWorktree } from "../metadata";
import { assertAbsolute, assertInsidePath } from "../paths";
import { createRunState, loadRunState, runStatePath, saveRunState } from "../runState";
import { performSelfDestruction } from "../selfDestruct";
import { normalizeOptionalThreadId } from "../threadId";
import type { CodexPaths, FinalSummary, SdoatConfig, TaskMetadata } from "../types";

interface TaskMergeCleanInput {
  worktreePath?: string;
  metaFile?: string;
  testCommands: string[];
  threadId?: string;
  uiHookCmd?: string;
}

export function runTaskMergeClean(
  input: TaskMergeCleanInput,
  config: SdoatConfig,
  paths: CodexPaths,
  logger: Logger
): FinalSummary {
  const phase = "task_merge_clean";
  const metadata = resolveMetadata(input, phase);
  const repoRoot = fs.realpathSync(metadata.repo_root);
  const worktreePath = fs.realpathSync(metadata.worktree_path);
  assertInsidePath(worktreePath, paths.worktreesDir, phase, "worktree_path");
  validateTaskBranch(metadata.branch, phase);
  assertNotProtectedBranch(metadata.branch, config.git.protected_branches, phase);
  assertNotProtectedBranch(metadata.parent, config.git.protected_branches, phase);
  const normalizedThreadId = normalizeOptionalThreadId(input.threadId ?? metadata.thread_id ?? null, phase);

  const runContext = {
    codex_home: paths.codexHome,
    repo_root: repoRoot,
    worktree_path: worktreePath,
    task_branch: metadata.branch,
    parent_branch: metadata.parent,
    thread_id: normalizedThreadId,
    remote: config.git.remote,
    ui_hook_cmd: input.uiHookCmd ?? config.ui_removal.hook_cmd,
    test_commands: input.testCommands
  };

  const initialRunState = createRunState(runContext, lockFilePath(paths, repoRoot, metadata.branch));
  const runFile = runStatePath(paths, initialRunState.run_id);
  saveRunState(runFile, initialRunState);

  const contextualLogger = logger.withContext({
    run_id: initialRunState.run_id,
    repo_root: repoRoot,
    branch: metadata.branch,
    parent: metadata.parent
  });
  contextualLogger.info(phase, "run_created", { run_id: initialRunState.run_id, run_file: runFile });

  try {
    runMergeAndPush(metadata, runContext.test_commands, config, contextualLogger);
    const updated = { ...initialRunState };
    updated.phases.merge_ok = true;
    updated.phases.push_ok = true;
    saveRunState(runFile, updated);

    const exitCode = performSelfDestruction(paths, config, runFile, contextualLogger);
    return {
      branch: metadata.branch,
      parent: metadata.parent,
      worktree_path: worktreePath,
      files_purged: loadPurgedCount(runFile),
      ui_removal_status: loadUiRemovalStatus(runFile),
      restart_required: loadRestartRequired(runFile),
      exit_code: exitCode,
      run_id: initialRunState.run_id
    };
  } catch (error) {
    const normalized = error instanceof SdoatError
      ? error
      : new SdoatError(String(error), EXIT_CODES.CLEANUP_INTERRUPTED, phase);
    const latest = loadRunState(runFile);
    latest.last_error = {
      phase: normalized.phase,
      message: normalized.message,
      exit_code: normalized.exitCode,
      at: new Date().toISOString()
    };
    saveRunState(runFile, latest);
    throw normalized;
  }
}

function resolveMetadata(input: TaskMergeCleanInput, phase: string): TaskMetadata {
  if (!input.worktreePath && !input.metaFile) {
    throw new SdoatError(
      "Either --worktree-path or --meta-file must be provided.",
      EXIT_CODES.INVALID_ARGS,
      phase
    );
  }
  if (input.worktreePath) {
    assertAbsolute(input.worktreePath, phase, "worktree-path");
    return readTaskMetadataFromWorktree(input.worktreePath);
  }
  assertAbsolute(input.metaFile as string, phase, "meta-file");
  const metadata = readTaskMetadataFromMetaFile(input.metaFile as string);
  const expectedMetaPath = path.join(metadata.worktree_path, TASK_META_FILENAME);
  if (fs.realpathSync(input.metaFile as string) !== fs.realpathSync(expectedMetaPath)) {
    throw new SdoatError(
      "meta-file does not match metadata.worktree_path/.codex-task.json",
      EXIT_CODES.INVALID_ARGS,
      phase
    );
  }
  return metadata;
}

function runMergeAndPush(
  metadata: TaskMetadata,
  testCommands: string[],
  config: SdoatConfig,
  logger: Logger
): void {
  const phase = "merge";
  const mergeCwd = metadata.worktree_path;
  runGit(mergeCwd, ["checkout", "--ignore-other-worktrees", metadata.branch], {
    phase,
    errorCode: EXIT_CODES.MERGE_OR_PUSH_FAILURE
  });
  autoCommitDirtyWorktree(mergeCwd);
  ensureCleanWorkingTree(mergeCwd, phase, "task branch checkpoint");

  runGit(mergeCwd, ["fetch", config.git.remote, "--prune"], {
    phase,
    errorCode: EXIT_CODES.MERGE_OR_PUSH_FAILURE
  });

  const remoteParentRef = `refs/remotes/${config.git.remote}/${metadata.parent}`;
  const localParentRef = `refs/heads/${metadata.parent}`;
  const hasRemoteParent = gitBoolean(mergeCwd, ["show-ref", "--verify", remoteParentRef]);
  const hasLocalParent = gitBoolean(mergeCwd, ["show-ref", "--verify", localParentRef]);

  if (!hasLocalParent && !hasRemoteParent) {
    throw new SdoatError(
      `Parent branch not found locally or on ${config.git.remote}: ${metadata.parent}`,
      EXIT_CODES.MERGE_OR_PUSH_FAILURE,
      phase
    );
  }

  if (hasLocalParent) {
    runGit(mergeCwd, ["checkout", "--ignore-other-worktrees", metadata.parent], {
      phase,
      errorCode: EXIT_CODES.MERGE_OR_PUSH_FAILURE
    });
  } else {
    runGit(
      mergeCwd,
      [
        "checkout",
        "--ignore-other-worktrees",
        "-b",
        metadata.parent,
        "--track",
        `${config.git.remote}/${metadata.parent}`
      ],
      {
        phase,
        errorCode: EXIT_CODES.MERGE_OR_PUSH_FAILURE
      }
    );
  }

  if (hasRemoteParent) {
    runGit(mergeCwd, ["merge", "--ff-only", `${config.git.remote}/${metadata.parent}`], {
      phase,
      errorCode: EXIT_CODES.MERGE_OR_PUSH_FAILURE
    });
  }
  ensureCleanWorkingTree(mergeCwd, phase, "parent branch before merge");

  const mergeResult = runGit(
    mergeCwd,
    ["merge", "--no-ff", metadata.branch],
    {
      allowFailure: true,
      phase,
      errorCode: EXIT_CODES.MERGE_OR_PUSH_FAILURE
    }
  );

  if (mergeResult.status !== 0) {
    const unresolved = getUnmergedFiles(mergeCwd);
    if (unresolved.length === 0) {
      throw new SdoatError(
        `Merge failed without conflict files: ${mergeResult.stderr || mergeResult.stdout}`,
        EXIT_CODES.MERGE_OR_PUSH_FAILURE,
        phase
      );
    }
    resolveMergeConflicts(mergeCwd, unresolved, logger);
    const unresolvedAfter = getUnmergedFiles(mergeCwd);
    if (unresolvedAfter.length > 0) {
      throw new SdoatError(
        `Unresolved conflicts remain: ${unresolvedAfter.join(", ")}`,
        EXIT_CODES.MERGE_OR_PUSH_FAILURE,
        phase
      );
    }
    for (const relativePath of unresolved) {
      const absolutePath = path.join(mergeCwd, relativePath);
      if (hasConflictMarkers(absolutePath)) {
        throw new SdoatError(
          `Conflict markers remain in ${relativePath}`,
          EXIT_CODES.MERGE_OR_PUSH_FAILURE,
          phase
        );
      }
    }
    if (gitBoolean(mergeCwd, ["rev-parse", "-q", "--verify", "MERGE_HEAD"])) {
      runGit(
        mergeCwd,
        ["commit", "-m", `merge(codex): merge ${metadata.branch} into ${metadata.parent}`],
        {
          phase,
          errorCode: EXIT_CODES.MERGE_OR_PUSH_FAILURE
        }
      );
    }
  }

  if (testCommands.length === 0) {
    logger.warn("tests", "skip_no_configured_commands", {});
  } else {
    for (const command of testCommands) {
      logger.info("tests", "run", { command });
      runShell(command, mergeCwd, "tests", EXIT_CODES.MERGE_OR_PUSH_FAILURE);
    }
  }

  runGit(mergeCwd, ["push", config.git.remote, metadata.parent], {
    phase: "push",
    errorCode: EXIT_CODES.MERGE_OR_PUSH_FAILURE
  });
}

function autoCommitDirtyWorktree(worktreePath: string): void {
  const status = runGit(worktreePath, ["status", "--porcelain"], {
    phase: "merge",
    errorCode: EXIT_CODES.MERGE_OR_PUSH_FAILURE
  }).stdout.trim();
  if (!status) {
    return;
  }
  runGit(worktreePath, ["add", "-A"], {
    phase: "merge",
    errorCode: EXIT_CODES.MERGE_OR_PUSH_FAILURE
  });
  runGit(worktreePath, ["commit", "-m", "chore(codex): checkpoint before autonomous merge"], {
    phase: "merge",
    errorCode: EXIT_CODES.MERGE_OR_PUSH_FAILURE
  });
}

function ensureCleanWorkingTree(cwd: string, phase: string, context: string): void {
  const status = runGit(cwd, ["status", "--porcelain"], {
    phase,
    errorCode: EXIT_CODES.MERGE_OR_PUSH_FAILURE
  }).stdout.trim();
  if (status) {
    throw new SdoatError(
      `Working tree must be clean (${context}) before merge operations.`,
      EXIT_CODES.MERGE_OR_PUSH_FAILURE,
      phase,
      { context, status }
    );
  }
}

function getUnmergedFiles(repoRoot: string): string[] {
  const output = runGit(repoRoot, ["diff", "--name-only", "--diff-filter=U"], {
    allowFailure: true,
    phase: "merge"
  }).stdout.trim();
  if (!output) {
    return [];
  }
  return output.split("\n").map((line) => line.trim()).filter(Boolean);
}

function loadPurgedCount(runFile: string): number {
  const state = JSON.parse(fs.readFileSync(runFile, "utf8")) as { summary?: { files_purged?: number } };
  return state.summary?.files_purged ?? 0;
}

function loadUiRemovalStatus(runFile: string): "pending" | "removed" | "best_effort_only" | "skipped" {
  const state = JSON.parse(fs.readFileSync(runFile, "utf8")) as {
    summary?: { ui_removal_status?: "pending" | "removed" | "best_effort_only" | "skipped" };
  };
  return state.summary?.ui_removal_status ?? "pending";
}

function loadRestartRequired(runFile: string): boolean {
  const state = JSON.parse(fs.readFileSync(runFile, "utf8")) as { summary?: { restart_required?: boolean } };
  return state.summary?.restart_required ?? false;
}
