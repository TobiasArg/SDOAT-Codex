import test from "node:test";
import assert from "node:assert/strict";

import { normalizeOptionalThreadId, normalizeThreadId } from "../../src/threadId";

test("normalizeThreadId accepts stable thread tokens", () => {
  assert.equal(normalizeThreadId("019ca5b4-7f92-7180-91d4-9d5d4e16b298", "unit"), "019ca5b4-7f92-7180-91d4-9d5d4e16b298");
  assert.equal(normalizeThreadId("thread_abc.123", "unit"), "thread_abc.123");
});

test("normalizeThreadId rejects traversal and shell metacharacters", () => {
  assert.throws(() => normalizeThreadId("../evil", "unit"));
  assert.throws(() => normalizeThreadId("x;rm -rf /", "unit"));
  assert.throws(() => normalizeThreadId("a/b", "unit"));
});

test("normalizeOptionalThreadId handles nullish values", () => {
  assert.equal(normalizeOptionalThreadId(null, "unit"), null);
  assert.equal(normalizeOptionalThreadId(undefined, "unit"), null);
});

