import fs from "node:fs";

import { EXIT_CODES } from "./constants";
import { SdoatError } from "./errors";
import type { SdoatConfig } from "./types";

const DEFAULT_CONFIG: SdoatConfig = {
  version: 1,
  git: {
    remote: "origin",
    protected_branches: ["main", "master"]
  },
  tests: {
    commands: []
  },
  conflicts: {
    policy: "path-matrix"
  },
  ui_removal: {
    hook_cmd: null
  }
};

export function loadConfig(configPath?: string): SdoatConfig {
  if (!configPath) {
    return structuredClone(DEFAULT_CONFIG);
  }

  let parsed: unknown;
  try {
    const raw = fs.readFileSync(configPath, "utf8");
    parsed = JSON.parse(raw);
  } catch (error) {
    throw new SdoatError(
      `Failed to load config: ${error instanceof Error ? error.message : String(error)}`,
      EXIT_CODES.INVALID_ARGS,
      "config"
    );
  }

  if (!parsed || typeof parsed !== "object") {
    throw new SdoatError("Config JSON must be an object.", EXIT_CODES.INVALID_ARGS, "config");
  }
  const obj = parsed as Partial<SdoatConfig>;
  const merged: SdoatConfig = structuredClone(DEFAULT_CONFIG);

  if (obj.version !== undefined && obj.version !== 1) {
    throw new SdoatError("Unsupported config version; expected version: 1.", EXIT_CODES.INVALID_ARGS, "config");
  }
  if (obj.git?.remote) {
    merged.git.remote = obj.git.remote;
  }
  if (obj.git?.protected_branches) {
    merged.git.protected_branches = [...obj.git.protected_branches];
  }
  if (obj.tests?.commands) {
    merged.tests.commands = [...obj.tests.commands];
  }
  if (obj.conflicts?.policy) {
    merged.conflicts.policy = obj.conflicts.policy;
  }
  if (obj.ui_removal?.hook_cmd !== undefined) {
    merged.ui_removal.hook_cmd = obj.ui_removal.hook_cmd;
  }

  return merged;
}

