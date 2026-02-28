import { EXIT_CODES } from "./constants";
import { SdoatError } from "./errors";

const THREAD_ID_REGEX = /^[A-Za-z0-9][A-Za-z0-9._-]{0,127}$/;

export function normalizeOptionalThreadId(
  value: string | null | undefined,
  phase: string
): string | null {
  if (value === null || value === undefined) {
    return null;
  }
  return normalizeThreadId(value, phase);
}

export function normalizeThreadId(value: string, phase: string): string {
  const trimmed = value.trim();
  if (!trimmed) {
    throw new SdoatError("thread-id cannot be empty.", EXIT_CODES.INVALID_ARGS, phase);
  }
  if (!THREAD_ID_REGEX.test(trimmed)) {
    throw new SdoatError(
      "Invalid thread-id. Allowed pattern: ^[A-Za-z0-9][A-Za-z0-9._-]{0,127}$",
      EXIT_CODES.INVALID_ARGS,
      phase
    );
  }
  return trimmed;
}

