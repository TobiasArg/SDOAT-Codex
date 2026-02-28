import fs from "node:fs";

import { EXIT_CODES } from "./constants";
import { assertNotProtectedBranch, validateTaskBranch } from "./branch";
import { SdoatError, toSdoatError } from "./errors";
import { gitBoolean, runGit, runShell } from "./git";
import { acquireLock, releaseLock } from "./lock";
import { assertInsidePath } from "./paths";
import { loadRunState, saveRunState } from "./runState";
import { archiveSessions, buildSessionManifest, purgeSessions } from "./sessions";
import { normalizeOptionalThreadId } from "./threadId";
import type { Logger } from "./logger";
import type { CodexPaths, RunState, SdoatConfig } from "./types";

export function performSelfDestruction(
  paths: CodexPaths,
  config: SdoatConfig,
  runStateFile: string,
  logger: Logger
): number {
  let state: RunState = loadRunState(runStateFile);
  state.context.thread_id = normalizeOptionalThreadId(state.context.thread_id, "self_destruct");
  const lockPath = acquireLock(paths, state.context.repo_root, state.context.task_branch, state.run_id);
  state.lock_file = lockPath;
  saveRunState(runStateFile, state);

  try {
    if (!state.phases.git_cleanup_ok || !state.phases.sessions_archived_ok || !state.phases.sessions_purged_ok) {
      ensureMergeGate(state, logger);
    }

    if (!state.phases.git_cleanup_ok) {
      runGitCleanup(paths, config, state, logger);
      state.phases.git_cleanup_ok = true;
      saveRunState(runStateFile, state);
    }

    if (!state.phases.sessions_archived_ok) {
      if (state.context.thread_id === null) {
        logger.info("sessions_archive", "skip_no_thread_id", {});
      } else {
        if (state.manifest.length === 0) {
          state.manifest = buildSessionManifest(paths, state.context.thread_id);
        }
        archiveSessions(state.manifest);
      }
      state.phases.sessions_archived_ok = true;
      saveRunState(runStateFile, state);
    }

    if (!state.phases.sessions_purged_ok) {
      if (state.context.thread_id === null) {
        logger.info("sessions_purge", "skip_no_thread_id", {});
      } else {
        const purgedNow = purgeSessions(state.manifest, paths);
        state.summary.files_purged += purgedNow;
      }
      state.phases.sessions_purged_ok = true;
      saveRunState(runStateFile, state);
    }

    if (!state.phases.finalize_ok) {
      applyUiRemovalPolicy(state, logger);
      state.phases.finalize_ok = true;
      saveRunState(runStateFile, state);
    }

    releaseLock(lockPath);
    return state.summary.ui_removal_status === "best_effort_only"
      ? EXIT_CODES.UI_REMOVAL_BEST_EFFORT_ONLY
      : EXIT_CODES.SUCCESS;
  } catch (error) {
    state = loadRunState(runStateFile);
    const normalized = toSdoatError(error, "self_destruct");
    state.last_error = {
      phase: normalized.phase,
      message: normalized.message,
      exit_code: normalized.exitCode,
      at: new Date().toISOString()
    };
    saveRunState(runStateFile, state);
    if (normalized.exitCode === EXIT_CODES.MERGE_GATE_FAILURE) {
      releaseLock(lockPath);
    }
    throw normalized;
  }
}

function ensureMergeGate(state: RunState, logger: Logger): void {
  const result = runGit(
    state.context.repo_root,
    [
      "merge-base",
      "--is-ancestor",
      state.context.task_branch,
      state.context.parent_branch
    ],
    { allowFailure: true, phase: "merge_gate" }
  );
  if (result.status !== 0) {
    throw new SdoatError(
      `Merge gate failed for ${state.context.task_branch} -> ${state.context.parent_branch}`,
      EXIT_CODES.MERGE_GATE_FAILURE,
      "merge_gate"
    );
  }
  logger.info("merge_gate", "ok", {
    task_branch: state.context.task_branch,
    parent_branch: state.context.parent_branch
  });
}

function runGitCleanup(paths: CodexPaths, config: SdoatConfig, state: RunState, logger: Logger): void {
  validateTaskBranch(state.context.task_branch, "git_cleanup");
  assertNotProtectedBranch(state.context.task_branch, config.git.protected_branches, "git_cleanup");
  assertInsidePath(state.context.worktree_path, paths.worktreesDir, "git_cleanup", "worktree_path");

  if (fs.existsSync(state.context.worktree_path)) {
    runGit(
      state.context.repo_root,
      ["worktree", "remove", "--force", state.context.worktree_path],
      {
        phase: "git_cleanup",
        errorCode: EXIT_CODES.CLEANUP_INTERRUPTED
      }
    );
  }

  if (gitBoolean(state.context.repo_root, ["show-ref", "--verify", `refs/heads/${state.context.task_branch}`])) {
    runGit(state.context.repo_root, ["branch", "-D", state.context.task_branch], {
      phase: "git_cleanup",
      errorCode: EXIT_CODES.CLEANUP_INTERRUPTED
    });
  }

  const remoteExists = runGit(
    state.context.repo_root,
    ["ls-remote", "--exit-code", "--heads", state.context.remote, state.context.task_branch],
    { allowFailure: true, phase: "git_cleanup" }
  );
  if (remoteExists.status === 0) {
    runGit(
      state.context.repo_root,
      ["push", state.context.remote, "--delete", state.context.task_branch],
      {
        phase: "git_cleanup",
        errorCode: EXIT_CODES.CLEANUP_INTERRUPTED
      }
    );
  }

  runGit(state.context.repo_root, ["fetch", state.context.remote, "--prune"], {
    phase: "git_cleanup",
    errorCode: EXIT_CODES.CLEANUP_INTERRUPTED
  });

  logger.info("git_cleanup", "done", {
    task_branch: state.context.task_branch,
    worktree_path: state.context.worktree_path
  });
}

function applyUiRemovalPolicy(state: RunState, logger: Logger): void {
  const hook = state.context.ui_hook_cmd;
  const threadId = state.context.thread_id;
  if (!threadId) {
    state.summary.ui_removal_status = "skipped";
    state.summary.restart_required = false;
    logger.info("ui_removal", "skip_no_thread_id", {});
    return;
  }

  if (!hook) {
    state.summary.ui_removal_status = "best_effort_only";
    state.summary.restart_required = true;
    logger.warn("ui_removal", "hook_unavailable", { restart_required: true });
    return;
  }

  const command = hook.split("{thread_id}").join(threadId);
  try {
    runShell(command, state.context.repo_root, "ui_removal", EXIT_CODES.CLEANUP_INTERRUPTED);
    state.summary.ui_removal_status = "removed";
    state.summary.restart_required = false;
    logger.info("ui_removal", "hook_success", {});
  } catch {
    state.summary.ui_removal_status = "best_effort_only";
    state.summary.restart_required = true;
    logger.warn("ui_removal", "hook_failed_best_effort", { restart_required: true });
  }
}
