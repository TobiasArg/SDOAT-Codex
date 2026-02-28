import type { ExitCode } from "./constants";

export interface GitConfig {
  remote: string;
  protected_branches: string[];
}

export interface TestsConfig {
  commands: string[];
}

export interface ConflictsConfig {
  policy: "path-matrix";
}

export interface UiRemovalConfig {
  hook_cmd: string | null;
}

export interface SdoatConfig {
  version: 1;
  git: GitConfig;
  tests: TestsConfig;
  conflicts: ConflictsConfig;
  ui_removal: UiRemovalConfig;
}

export interface CodexPaths {
  codexHome: string;
  sessionsDir: string;
  archivedSessionsDir: string;
  worktreesDir: string;
  tmpDir: string;
  locksDir: string;
  runStateDir: string;
  skillsDir: string;
}

export interface TaskMetadata {
  branch: string;
  parent: string;
  repo_root: string;
  worktree_path: string;
  thread_id: string | null;
  created_at: string;
  task_description: string;
}

export interface SessionManifestEntry {
  source_path: string;
  archive_path: string;
  size_bytes: number;
  sha256: string;
  archived: boolean;
  purged: boolean;
}

export interface RunPhases {
  preflight_ok: boolean;
  merge_ok: boolean;
  push_ok: boolean;
  git_cleanup_ok: boolean;
  sessions_archived_ok: boolean;
  sessions_purged_ok: boolean;
  finalize_ok: boolean;
}

export interface RunContext {
  codex_home: string;
  repo_root: string;
  worktree_path: string;
  task_branch: string;
  parent_branch: string;
  thread_id: string | null;
  remote: string;
  ui_hook_cmd: string | null;
  test_commands: string[];
}

export interface RunSummary {
  files_purged: number;
  ui_removal_status: "pending" | "removed" | "best_effort_only" | "skipped";
  restart_required: boolean;
}

export interface RunState {
  version: 1;
  run_id: string;
  created_at: string;
  updated_at: string;
  lock_file: string;
  phases: RunPhases;
  context: RunContext;
  manifest: SessionManifestEntry[];
  summary: RunSummary;
  last_error?: {
    phase: string;
    message: string;
    exit_code: ExitCode;
    at: string;
  };
}

export interface FinalSummary {
  branch: string;
  parent: string;
  worktree_path: string;
  files_purged: number;
  ui_removal_status: RunSummary["ui_removal_status"];
  restart_required: boolean;
  exit_code: ExitCode;
  run_id: string | null;
}

export interface CliOptions {
  command: string | null;
  flags: Record<string, string | string[] | boolean>;
}

