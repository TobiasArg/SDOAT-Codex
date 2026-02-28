import fs from "node:fs";
import path from "node:path";

import { EXIT_CODES } from "./constants";
import { SdoatError } from "./errors";

export function resolveRealDirectory(inputPath: string, phase: string): string {
  if (!inputPath || !inputPath.trim()) {
    throw new SdoatError("Path is empty.", EXIT_CODES.PREFLIGHT_FAILURE, phase);
  }
  const resolved = fs.realpathSync(inputPath);
  const stats = fs.statSync(resolved);
  if (!stats.isDirectory()) {
    throw new SdoatError(
      `Path is not a directory: ${resolved}`,
      EXIT_CODES.PREFLIGHT_FAILURE,
      phase
    );
  }
  return resolved;
}

export function assertAbsolute(inputPath: string, phase: string, label: string): void {
  if (!path.isAbsolute(inputPath)) {
    throw new SdoatError(
      `${label} must be an absolute path: ${inputPath}`,
      EXIT_CODES.INVALID_ARGS,
      phase
    );
  }
}

export function assertInsidePath(
  candidatePath: string,
  basePath: string,
  phase: string,
  label: string
): string {
  const candidateReal = fs.realpathSync(candidatePath);
  const baseReal = fs.realpathSync(basePath);
  if (candidateReal === baseReal || candidateReal.startsWith(`${baseReal}${path.sep}`)) {
    return candidateReal;
  }
  throw new SdoatError(
    `${label} must stay inside ${baseReal}.`,
    EXIT_CODES.PREFLIGHT_FAILURE,
    phase,
    { candidate: candidateReal, base: baseReal }
  );
}

export function safeMkdir(targetPath: string): void {
  fs.mkdirSync(targetPath, { recursive: true });
}

export function writeJsonAtomic(targetPath: string, payload: unknown): void {
  const tmpPath = `${targetPath}.tmp-${process.pid}-${Date.now()}`;
  fs.writeFileSync(tmpPath, `${JSON.stringify(payload, null, 2)}\n`, "utf8");
  fs.renameSync(tmpPath, targetPath);
}

export function removeEmptyParents(startDir: string, stopDir: string): void {
  let current = startDir;
  while (current.startsWith(stopDir) && current !== stopDir) {
    const entries = fs.readdirSync(current);
    if (entries.length > 0) {
      return;
    }
    fs.rmdirSync(current);
    current = path.dirname(current);
  }
}

