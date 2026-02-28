---
name: sdoat-codex
description: Autonomous Codex task lifecycle with deterministic worktree creation, merge/push orchestration, and safe resumable self-destruction after merge gate validation. Use when Codex must run a full no-prompt task flow from branch start through cleanup.
---

# SDOAT Codex

Use this skill to run an autonomous task lifecycle with deterministic cleanup and resumable recovery.

## Commands

- Install skill bundle:
  - `npx @sdoat/sdoat-skill-codex install-skill`
- Start task:
  - `npx @sdoat/sdoat-skill-codex task-start --repo-root <abs-path> --parent-branch <branch> --task-description "<description>" [--task-branch codex/<kebab>] [--thread-id <id>]`
- Merge and cleanup:
  - `npx @sdoat/sdoat-skill-codex task-merge-clean --worktree-path <abs-path> [--test-command "<cmd>"] [--thread-id <id>] [--ui-hook-cmd "<cmd with {thread_id}>"]`
- Resume interrupted cleanup:
  - `npx @sdoat/sdoat-skill-codex resume --run-id <id>`

## Safety Model

- Validate CODEX_HOME before mutations.
- Enforce task branch format `codex/<kebab>`.
- Block protected branches (`main`, `master`) from destructive operations.
- Require merge-gate (`merge-base --is-ancestor`) before cleanup.
- Use lock file and run-state checkpoints for idempotent resume.
