import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

import { assertInsidePath } from "../../src/paths";

test("assertInsidePath allows child path", () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "sdoat-paths-"));
  const base = path.join(tmp, "base");
  const child = path.join(base, "child");
  fs.mkdirSync(child, { recursive: true });
  assert.equal(assertInsidePath(child, base, "unit", "child"), fs.realpathSync(child));
});

test("assertInsidePath rejects outside path", () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "sdoat-paths-"));
  const base = path.join(tmp, "base");
  const child = path.join(tmp, "outside");
  fs.mkdirSync(base, { recursive: true });
  fs.mkdirSync(child, { recursive: true });
  assert.throws(() => assertInsidePath(child, base, "unit", "child"));
});

