import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";

import { EXIT_CODES } from "./constants";
import { SdoatError } from "./errors";
import { removeEmptyParents } from "./paths";
import { normalizeThreadId } from "./threadId";
import type { CodexPaths, SessionManifestEntry } from "./types";

interface SessionMetaLine {
  type?: string;
  payload?: {
    id?: string;
  };
}

export function buildSessionManifest(paths: CodexPaths, threadId: string): SessionManifestEntry[] {
  const normalizedThreadId = normalizeThreadId(threadId, "sessions_manifest");
  const archiveBase = fs.realpathSync(paths.archivedSessionsDir);
  const threadArchiveRoot = path.resolve(archiveBase, normalizedThreadId);
  const files = [
    ...listJsonlFiles(paths.sessionsDir),
    ...listJsonlFiles(paths.archivedSessionsDir)
  ];

  const manifest: SessionManifestEntry[] = [];
  for (const filePath of files) {
    if (filePath === threadArchiveRoot || filePath.startsWith(`${threadArchiveRoot}${path.sep}`)) {
      continue;
    }
    if (!matchesThreadId(filePath, normalizedThreadId)) {
      continue;
    }
    const stats = fs.statSync(filePath);
    const hash = sha256File(filePath);
    const basename = path.basename(filePath);
    const archivePath = safeArchivePath(archiveBase, normalizedThreadId, `${hash.slice(0, 12)}-${basename}`);
    manifest.push({
      source_path: filePath,
      archive_path: archivePath,
      size_bytes: stats.size,
      sha256: hash,
      archived: false,
      purged: false
    });
  }
  return dedupeManifestBySource(manifest);
}

export function archiveSessions(manifest: SessionManifestEntry[]): void {
  for (const entry of manifest) {
    if (entry.archived) {
      continue;
    }
    fs.mkdirSync(path.dirname(entry.archive_path), { recursive: true });
    if (!fs.existsSync(entry.source_path)) {
      throw new SdoatError(
        `Manifest source missing during archive: ${entry.source_path}`,
        EXIT_CODES.CLEANUP_INTERRUPTED,
        "sessions_archive"
      );
    }
    fs.copyFileSync(entry.source_path, entry.archive_path);
    const archivedHash = sha256File(entry.archive_path);
    if (archivedHash !== entry.sha256) {
      throw new SdoatError(
        `Archive checksum mismatch for ${entry.source_path}`,
        EXIT_CODES.CLEANUP_INTERRUPTED,
        "sessions_archive"
      );
    }
    entry.archived = true;
  }
}

export function purgeSessions(manifest: SessionManifestEntry[], paths: CodexPaths): number {
  let purgedCount = 0;
  for (const entry of manifest) {
    if (entry.purged) {
      continue;
    }
    if (!entry.archived) {
      throw new SdoatError(
        `Cannot purge before archive: ${entry.source_path}`,
        EXIT_CODES.CLEANUP_INTERRUPTED,
        "sessions_purge"
      );
    }
    if (entry.source_path === entry.archive_path) {
      entry.purged = true;
      continue;
    }
    if (fs.existsSync(entry.source_path)) {
      fs.unlinkSync(entry.source_path);
      purgedCount += 1;
      const sourceParent = path.dirname(entry.source_path);
      if (sourceParent.startsWith(paths.sessionsDir)) {
        removeEmptyParents(sourceParent, paths.sessionsDir);
      }
      if (sourceParent.startsWith(paths.archivedSessionsDir)) {
        removeEmptyParents(sourceParent, paths.archivedSessionsDir);
      }
    }
    entry.purged = true;
  }
  return purgedCount;
}

export function matchesThreadId(filePath: string, threadId: string): boolean {
  if (!fs.existsSync(filePath)) {
    return false;
  }
  const content = fs.readFileSync(filePath, "utf8");
  const lines = content.split("\n");
  for (const line of lines) {
    if (!line.trim()) {
      continue;
    }
    try {
      const parsed = JSON.parse(line) as SessionMetaLine;
      if (parsed.type === "session_meta" && parsed.payload?.id === threadId) {
        return true;
      }
    } catch {
      continue;
    }
  }
  return false;
}

function listJsonlFiles(root: string): string[] {
  if (!fs.existsSync(root)) {
    return [];
  }
  const out: string[] = [];
  walk(root, out);
  return out;
}

function walk(current: string, out: string[]): void {
  const stats = fs.statSync(current);
  if (stats.isFile() && current.endsWith(".jsonl")) {
    out.push(fs.realpathSync(current));
    return;
  }
  if (!stats.isDirectory()) {
    return;
  }
  const entries = fs.readdirSync(current);
  for (const entry of entries) {
    walk(path.join(current, entry), out);
  }
}

function sha256File(filePath: string): string {
  const hash = crypto.createHash("sha256");
  hash.update(fs.readFileSync(filePath));
  return hash.digest("hex");
}

function dedupeManifestBySource(entries: SessionManifestEntry[]): SessionManifestEntry[] {
  const map = new Map<string, SessionManifestEntry>();
  for (const entry of entries) {
    map.set(entry.source_path, entry);
  }
  return [...map.values()];
}

function safeArchivePath(archiveBase: string, threadId: string, fileName: string): string {
  const candidate = path.resolve(archiveBase, threadId, fileName);
  if (candidate === archiveBase || candidate.startsWith(`${archiveBase}${path.sep}`)) {
    return candidate;
  }
  throw new SdoatError("Resolved archive path escapes archived_sessions.", EXIT_CODES.CLEANUP_INTERRUPTED, "sessions_manifest");
}
