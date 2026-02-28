export const TASK_BRANCH_REGEX = /^codex\/[a-z0-9]+(-[a-z0-9]+){0,2}$/;
export const PROTECTED_BRANCHES = ["main", "master"] as const;

export const LOCKFILE_NAMES = new Set([
  "package-lock.json",
  "pnpm-lock.yaml",
  "yarn.lock",
  "go.sum",
  "Cargo.lock",
  "poetry.lock"
]);

export const TEXT_SOURCE_EXTENSIONS = new Set([
  ".ts",
  ".tsx",
  ".js",
  ".jsx",
  ".py",
  ".go",
  ".rs",
  ".java",
  ".c",
  ".cpp",
  ".h",
  ".md",
  ".json",
  ".yaml",
  ".yml"
]);

export const EXIT_CODES = {
  SUCCESS: 0,
  INVALID_ARGS: 2,
  PREFLIGHT_FAILURE: 3,
  MERGE_GATE_FAILURE: 4,
  MERGE_OR_PUSH_FAILURE: 5,
  CLEANUP_INTERRUPTED: 6,
  UI_REMOVAL_BEST_EFFORT_ONLY: 7
} as const;

export type ExitCode = (typeof EXIT_CODES)[keyof typeof EXIT_CODES];

