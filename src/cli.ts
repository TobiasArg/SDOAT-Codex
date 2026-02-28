#!/usr/bin/env node

import { EXIT_CODES } from "./constants";
import { getBooleanFlag, getStringArrayFlag, getStringFlag, parseCliOptions } from "./argParser";
import { loadConfig } from "./config";
import { SdoatError, toSdoatError } from "./errors";
import { Logger } from "./logger";
import { ensureRuntimeDirs, resolveCodexPaths } from "./preflight";
import { installSkill } from "./commands/installSkill";
import { runPreflight } from "./commands/preflightCommand";
import { runTaskStart } from "./commands/taskStart";
import { runTaskMergeClean } from "./commands/taskMergeClean";
import { runResume } from "./commands/resume";
import type { FinalSummary } from "./types";

function main(): number {
  const options = parseCliOptions(process.argv.slice(2));
  const jsonMode = getBooleanFlag(options.flags, "json");
  const logFile = getStringFlag(options.flags, "log-file");
  const logger = new Logger({ jsonMode, logFile });

  if (!options.command || options.command === "help" || options.command === "--help") {
    printUsage();
    return EXIT_CODES.SUCCESS;
  }

  try {
    const paths = resolveCodexPaths();
    const configPath = getStringFlag(options.flags, "config");
    const config = loadConfig(configPath);

    let summary: FinalSummary;
    switch (options.command) {
      case "preflight": {
        const repoRoot = getStringFlag(options.flags, "repo-root");
        summary = runPreflight(paths, repoRoot);
        break;
      }
      case "install-skill": {
        ensureRuntimeDirs(paths);
        const force = getBooleanFlag(options.flags, "force");
        summary = installSkill(paths, force, logger);
        break;
      }
      case "task-start": {
        ensureRuntimeDirs(paths);
        const repoRoot = requiredFlag(options.flags, "repo-root", "task-start");
        const parentBranch = requiredFlag(options.flags, "parent-branch", "task-start");
        const taskDescription = requiredFlag(options.flags, "task-description", "task-start");
        const taskBranch = getStringFlag(options.flags, "task-branch");
        const threadId = getStringFlag(options.flags, "thread-id");
        summary = runTaskStart(
          {
            repoRoot,
            parentBranch,
            taskDescription,
            taskBranch,
            threadId
          },
          config,
          paths,
          logger
        );
        break;
      }
      case "task-merge-clean": {
        ensureRuntimeDirs(paths);
        const worktreePath = getStringFlag(options.flags, "worktree-path");
        const metaFile = getStringFlag(options.flags, "meta-file");
        const threadId = getStringFlag(options.flags, "thread-id");
        const uiHookCmd = getStringFlag(options.flags, "ui-hook-cmd");
        const testCommands = getStringArrayFlag(options.flags, "test-command");
        summary = runTaskMergeClean(
          {
            worktreePath,
            metaFile,
            testCommands: testCommands.length > 0 ? testCommands : config.tests.commands,
            threadId,
            uiHookCmd
          },
          config,
          paths,
          logger
        );
        break;
      }
      case "resume": {
        ensureRuntimeDirs(paths);
        const runId = requiredFlag(options.flags, "run-id", "resume");
        const runFile = getStringFlag(options.flags, "run-file");
        summary = runResume({ runId, runFile }, config, paths, logger);
        break;
      }
      default:
        throw new SdoatError(`Unknown command: ${options.command}`, EXIT_CODES.INVALID_ARGS, "args");
    }

    logger.printSummary(summary);
    return summary.exit_code;
  } catch (error) {
    const normalized = toSdoatError(error, "main");
    logger.error(normalized.phase, "failed", {
      message: normalized.message,
      exit_code: normalized.exitCode,
      details: normalized.details
    });
    if (jsonMode) {
      process.stdout.write(
        `${JSON.stringify({
          error: normalized.message,
          phase: normalized.phase,
          exit_code: normalized.exitCode
        })}\n`
      );
    } else {
      process.stderr.write(`Error (${normalized.exitCode}) [${normalized.phase}]: ${normalized.message}\n`);
    }
    return normalized.exitCode;
  }
}

function requiredFlag(
  flags: Record<string, string | string[] | boolean>,
  name: string,
  phase: string
): string {
  const value = getStringFlag(flags, name);
  if (!value) {
    throw new SdoatError(`Missing required flag --${name}`, EXIT_CODES.INVALID_ARGS, phase);
  }
  return value;
}

function printUsage(): void {
  process.stdout.write(
    [
      "sdoat-codex <command> [flags]",
      "",
      "Commands:",
      "  install-skill      Install skill bundle into $CODEX_HOME/skills/sdoat-codex",
      "  preflight          Validate CODEX_HOME and optional --repo-root",
      "  task-start         Start autonomous task worktree lifecycle",
      "  task-merge-clean   Merge + push + deterministic self-destruction",
      "  resume             Resume interrupted cleanup run",
      "",
      "Common flags:",
      "  --config <json-path>",
      "  --repo-root <abs-path>",
      "  --log-file <path>",
      "  --json"
    ].join("\n") + "\n"
  );
}

const exitCode = main();
process.exitCode = exitCode;
