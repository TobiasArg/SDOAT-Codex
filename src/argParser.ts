import { EXIT_CODES } from "./constants";
import { SdoatError } from "./errors";
import type { CliOptions } from "./types";

export function parseCliOptions(argv: string[]): CliOptions {
  if (argv.length === 0) {
    return { command: null, flags: {} };
  }

  const command = argv[0] ?? null;
  const flags: Record<string, string | string[] | boolean> = {};

  for (let index = 1; index < argv.length; index += 1) {
    const token = argv[index];
    if (!token?.startsWith("--")) {
      throw new SdoatError(`Unexpected token: ${token}`, EXIT_CODES.INVALID_ARGS, "args");
    }
    const key = token.slice(2);
    if (!key) {
      throw new SdoatError("Invalid flag: --", EXIT_CODES.INVALID_ARGS, "args");
    }
    const next = argv[index + 1];
    const hasValue = Boolean(next) && !next?.startsWith("--");
    const value: string | boolean = hasValue ? (next as string) : true;
    if (hasValue) {
      index += 1;
    }
    const existing = flags[key];
    if (existing === undefined) {
      flags[key] = value;
      continue;
    }
    if (Array.isArray(existing)) {
      existing.push(String(value));
      continue;
    }
    flags[key] = [String(existing), String(value)];
  }

  return { command, flags };
}

export function getStringFlag(
  flags: Record<string, string | string[] | boolean>,
  key: string
): string | undefined {
  const value = flags[key];
  if (typeof value === "string") {
    return value;
  }
  if (Array.isArray(value)) {
    return value[value.length - 1];
  }
  return undefined;
}

export function getStringArrayFlag(
  flags: Record<string, string | string[] | boolean>,
  key: string
): string[] {
  const value = flags[key];
  if (value === undefined) {
    return [];
  }
  if (typeof value === "string") {
    return [value];
  }
  if (Array.isArray(value)) {
    return value.map(String);
  }
  return [];
}

export function getBooleanFlag(
  flags: Record<string, string | string[] | boolean>,
  key: string
): boolean {
  return flags[key] === true;
}

