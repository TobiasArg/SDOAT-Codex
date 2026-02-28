import test from "node:test";
import assert from "node:assert/strict";

import { EXIT_CODES } from "../../src/constants";

test("exit code mapping is stable", () => {
  assert.equal(EXIT_CODES.SUCCESS, 0);
  assert.equal(EXIT_CODES.INVALID_ARGS, 2);
  assert.equal(EXIT_CODES.PREFLIGHT_FAILURE, 3);
  assert.equal(EXIT_CODES.MERGE_GATE_FAILURE, 4);
  assert.equal(EXIT_CODES.MERGE_OR_PUSH_FAILURE, 5);
  assert.equal(EXIT_CODES.CLEANUP_INTERRUPTED, 6);
  assert.equal(EXIT_CODES.UI_REMOVAL_BEST_EFFORT_ONLY, 7);
});

