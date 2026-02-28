import { spawnSync } from "node:child_process";

import { EXIT_CODES, type ExitCode } from "./constants";
import { SdoatError } from "./errors";

interface GitRunOptions {
  cwd?: string;
  phase?: string;
  allowFailure?: boolean;
  errorCode?: ExitCode;
}

interface GitRunResult {
  stdout: string;
  stderr: string;
  status: number;
}

export function runGit(repoPath: string, args: string[], options?: GitRunOptions): GitRunResult {
  const cwd = options?.cwd ?? repoPath;
  const phase = options?.phase ?? "git";
  const result = spawnSync("git", args, {
    cwd,
    encoding: "utf8"
  });

  const stdout = result.stdout ?? "";
  const stderr = result.stderr ?? "";
  const status = result.status ?? 1;

  if (!options?.allowFailure && status !== 0) {
    throw new SdoatError(
      `git ${args.join(" ")} failed: ${stderr.trim() || stdout.trim() || "unknown error"}`,
      options?.errorCode ?? EXIT_CODES.CLEANUP_INTERRUPTED,
      phase,
      { args, cwd, stdout, stderr, status }
    );
  }

  return { stdout, stderr, status };
}

export function runShell(command: string, cwd: string, phase: string, errorCode: ExitCode): void {
  const result = spawnSync("sh", ["-lc", command], { cwd, encoding: "utf8" });
  if ((result.status ?? 1) !== 0) {
    throw new SdoatError(
      `Command failed: ${command}`,
      errorCode,
      phase,
      {
        command,
        cwd,
        stdout: result.stdout ?? "",
        stderr: result.stderr ?? "",
        status: result.status ?? 1
      }
    );
  }
}

export function gitBoolean(repoPath: string, args: string[], cwd?: string): boolean {
  const result = runGit(repoPath, args, { cwd, allowFailure: true });
  return result.status === 0;
}

