import test from "node:test";
import assert from "node:assert/strict";

import { generateTaskBranch, validateTaskBranch } from "../../src/branch";

test("generateTaskBranch creates deterministic codex branch", () => {
  const description = "Build deterministic cleanup";
  const first = generateTaskBranch(description);
  const second = generateTaskBranch(description);
  assert.equal(first, second);
  assert.match(first, /^codex\/[a-z0-9]+(-[a-z0-9]+){1,2}$/);
});

test("validateTaskBranch rejects invalid branch names", () => {
  assert.throws(() => validateTaskBranch("feature/test", "unit"));
  assert.throws(() => validateTaskBranch("codex/Bad-Name", "unit"));
  assert.doesNotThrow(() => validateTaskBranch("codex/task-a1b2c3", "unit"));
});

