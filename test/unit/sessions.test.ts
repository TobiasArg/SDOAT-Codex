import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

import { buildSessionManifest, matchesThreadId } from "../../src/sessions";
import type { CodexPaths } from "../../src/types";

function buildPaths(root: string): CodexPaths {
  return {
    codexHome: root,
    sessionsDir: path.join(root, "sessions"),
    archivedSessionsDir: path.join(root, "archived_sessions"),
    worktreesDir: path.join(root, "worktrees"),
    tmpDir: path.join(root, "tmp"),
    locksDir: path.join(root, "tmp", "locks"),
    runStateDir: path.join(root, "tmp", "self_destruction_runs"),
    skillsDir: path.join(root, "skills")
  };
}

test("matchesThreadId only accepts session_meta.payload.id", () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "sdoat-sessions-"));
  const file = path.join(root, "a.jsonl");
  fs.writeFileSync(
    file,
    [
      JSON.stringify({ type: "event_msg", payload: { id: "thread-1" } }),
      JSON.stringify({ type: "session_meta", payload: { id: "thread-2" } })
    ].join("\n")
  );
  assert.equal(matchesThreadId(file, "thread-1"), false);
  assert.equal(matchesThreadId(file, "thread-2"), true);
});

test("buildSessionManifest returns matched JSONL files only", () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "sdoat-sessions-"));
  const paths = buildPaths(root);
  fs.mkdirSync(path.join(paths.sessionsDir, "2026", "02", "28"), { recursive: true });
  fs.mkdirSync(path.join(paths.archivedSessionsDir, "old"), { recursive: true });
  fs.mkdirSync(path.join(paths.archivedSessionsDir, "th-1"), { recursive: true });

  const matchFile = path.join(paths.sessionsDir, "2026", "02", "28", "match.jsonl");
  const noMatchFile = path.join(paths.sessionsDir, "2026", "02", "28", "no-match.jsonl");
  const alreadyArchivedFile = path.join(paths.archivedSessionsDir, "th-1", "already.jsonl");
  fs.writeFileSync(matchFile, `${JSON.stringify({ type: "session_meta", payload: { id: "th-1" } })}\n`);
  fs.writeFileSync(noMatchFile, `${JSON.stringify({ type: "session_meta", payload: { id: "th-2" } })}\n`);
  fs.writeFileSync(alreadyArchivedFile, `${JSON.stringify({ type: "session_meta", payload: { id: "th-1" } })}\n`);

  const manifest = buildSessionManifest(paths, "th-1");
  assert.equal(manifest.length, 1);
  assert.equal(path.basename(manifest[0].source_path), "match.jsonl");
});
