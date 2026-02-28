import fs from "node:fs";
import path from "node:path";

import { EXIT_CODES } from "../constants";
import { SdoatError } from "../errors";
import type { Logger } from "../logger";
import { loadRunState, runStatePath } from "../runState";
import { performSelfDestruction } from "../selfDestruct";
import type { CodexPaths, FinalSummary, SdoatConfig } from "../types";

interface ResumeInput {
  runId: string;
  runFile?: string;
}

export function runResume(
  input: ResumeInput,
  config: SdoatConfig,
  paths: CodexPaths,
  logger: Logger
): FinalSummary {
  const phase = "resume";
  let filePath: string;
  if (input.runFile) {
    filePath = path.isAbsolute(input.runFile) ? input.runFile : path.resolve(input.runFile);
  } else {
    filePath = runStatePath(paths, input.runId);
  }

  if (!fs.existsSync(filePath)) {
    throw new SdoatError(`Run state file not found: ${filePath}`, EXIT_CODES.INVALID_ARGS, phase);
  }

  const state = loadRunState(filePath);
  if (!state.phases.merge_ok || !state.phases.push_ok) {
    throw new SdoatError(
      "Run cannot resume cleanup because merge_ok and push_ok are not both true.",
      EXIT_CODES.CLEANUP_INTERRUPTED,
      phase
    );
  }

  const contextualLogger = logger.withContext({
    run_id: state.run_id,
    repo_root: state.context.repo_root,
    branch: state.context.task_branch,
    parent: state.context.parent_branch
  });

  const exitCode = performSelfDestruction(paths, config, filePath, contextualLogger);
  const finalState = loadRunState(filePath);

  return {
    branch: finalState.context.task_branch,
    parent: finalState.context.parent_branch,
    worktree_path: finalState.context.worktree_path,
    files_purged: finalState.summary.files_purged,
    ui_removal_status: finalState.summary.ui_removal_status,
    restart_required: finalState.summary.restart_required,
    exit_code: exitCode,
    run_id: finalState.run_id
  };
}
