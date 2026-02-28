import fs from "node:fs";
import path from "node:path";

import type { FinalSummary } from "./types";

type Level = "info" | "warn" | "error";

interface LoggerContext {
  run_id?: string | null;
  repo_root?: string | null;
  branch?: string | null;
  parent?: string | null;
}

interface LogPayload extends LoggerContext {
  ts: string;
  level: Level;
  phase: string;
  event: string;
  details?: Record<string, unknown>;
}

interface LoggerOptions {
  jsonMode: boolean;
  logFile?: string;
  context?: LoggerContext;
}

export class Logger {
  private readonly jsonMode: boolean;
  private readonly logFile?: string;
  private readonly context: LoggerContext;

  public constructor(options: LoggerOptions) {
    this.jsonMode = options.jsonMode;
    this.logFile = options.logFile;
    this.context = options.context ?? {};
    if (this.logFile) {
      const dir = path.dirname(this.logFile);
      fs.mkdirSync(dir, { recursive: true });
    }
  }

  public withContext(context: LoggerContext): Logger {
    return new Logger({
      jsonMode: this.jsonMode,
      logFile: this.logFile,
      context: {
        ...this.context,
        ...context
      }
    });
  }

  public info(phase: string, event: string, details?: Record<string, unknown>): void {
    this.emit("info", phase, event, details);
  }

  public warn(phase: string, event: string, details?: Record<string, unknown>): void {
    this.emit("warn", phase, event, details);
  }

  public error(phase: string, event: string, details?: Record<string, unknown>): void {
    this.emit("error", phase, event, details);
  }

  public printSummary(summary: FinalSummary): void {
    this.emit("info", "summary", "final_summary", summary as unknown as Record<string, unknown>);
    const summaryText = JSON.stringify(summary);
    if (this.jsonMode) {
      process.stdout.write(`${summaryText}\n`);
      return;
    }
    process.stdout.write(`Summary: ${summaryText}\n`);
  }

  private emit(level: Level, phase: string, event: string, details?: Record<string, unknown>): void {
    const payload: LogPayload = {
      ts: new Date().toISOString(),
      level,
      phase,
      event,
      ...this.context,
      details
    };
    const serialized = JSON.stringify(payload);
    if (this.logFile) {
      fs.appendFileSync(this.logFile, `${serialized}\n`);
    }
    if (this.jsonMode) {
      process.stdout.write(`${serialized}\n`);
    } else {
      const detailText = details ? ` ${JSON.stringify(details)}` : "";
      process.stdout.write(`[${level}] ${phase}:${event}${detailText}\n`);
    }
  }
}

