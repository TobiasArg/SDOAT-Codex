import fs from "node:fs";
import path from "node:path";

import { EXIT_CODES } from "../constants";
import { SdoatError } from "../errors";
import type { Logger } from "../logger";
import type { CodexPaths, FinalSummary } from "../types";

export function installSkill(paths: CodexPaths, force: boolean, logger: Logger): FinalSummary {
  const sourceDir = path.resolve(__dirname, "..", "..", "skill", "sdoat-codex");
  const destination = path.join(paths.skillsDir, "sdoat-codex");
  if (!fs.existsSync(sourceDir)) {
    throw new SdoatError(`Skill source not found: ${sourceDir}`, EXIT_CODES.CLEANUP_INTERRUPTED, "install_skill");
  }

  fs.mkdirSync(paths.skillsDir, { recursive: true });

  if (fs.existsSync(destination)) {
    if (!force) {
      throw new SdoatError(
        `Skill already exists at ${destination}. Use --force to overwrite.`,
        EXIT_CODES.INVALID_ARGS,
        "install_skill"
      );
    }
    fs.rmSync(destination, { recursive: true, force: true });
  }

  fs.cpSync(sourceDir, destination, { recursive: true });
  logger.info("install_skill", "installed", { destination });

  return {
    branch: "",
    parent: "",
    worktree_path: "",
    files_purged: 0,
    ui_removal_status: "skipped",
    restart_required: true,
    exit_code: EXIT_CODES.SUCCESS,
    run_id: null
  };
}

