import { EXIT_CODES, type ExitCode } from "./constants";

export class SdoatError extends Error {
  public readonly exitCode: ExitCode;
  public readonly phase: string;
  public readonly details: Record<string, unknown> | undefined;

  public constructor(
    message: string,
    exitCode: ExitCode,
    phase: string,
    details?: Record<string, unknown>
  ) {
    super(message);
    this.name = "SdoatError";
    this.exitCode = exitCode;
    this.phase = phase;
    this.details = details;
  }
}

export function toSdoatError(error: unknown, phase = "runtime"): SdoatError {
  if (error instanceof SdoatError) {
    return error;
  }
  return new SdoatError(
    error instanceof Error ? error.message : String(error),
    EXIT_CODES.CLEANUP_INTERRUPTED,
    phase
  );
}

