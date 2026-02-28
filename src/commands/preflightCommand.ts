import fs from "node:fs";

import { EXIT_CODES } from "../constants";
import { SdoatError } from "../errors";
import { assertAbsolute } from "../paths";
import type { CodexPaths, FinalSummary } from "../types";

export function runPreflight(paths: CodexPaths, repoRoot?: string): FinalSummary {
  if (repoRoot) {
    assertAbsolute(repoRoot, "preflight", "repo-root");
    if (!fs.existsSync(repoRoot) || !fs.statSync(repoRoot).isDirectory()) {
      throw new SdoatError(`repo-root does not exist: ${repoRoot}`, EXIT_CODES.PREFLIGHT_FAILURE, "preflight");
    }
  }
  return {
    branch: "",
    parent: "",
    worktree_path: "",
    files_purged: 0,
    ui_removal_status: "skipped",
    restart_required: false,
    exit_code: EXIT_CODES.SUCCESS,
    run_id: null
  };
}

