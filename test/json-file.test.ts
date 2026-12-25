import { test } from "node:test";
import assert from "node:assert/strict";
import { writeFile } from "node:fs/promises";
import { join } from "node:path";
import { openJsonFile } from "../src/json-file.ts";
import { withTempDir } from "./helpers.ts";

test("a missing file opens as the fallback", async () => {
  await withTempDir(async (dir) => {
    assert.deepEqual((await openJsonFile(join(dir, "none.json"), { a: 1 })).get(), { a: 1 });
  });
});

test("a damaged file is an error, so nothing overwrites it", async () => {
  await withTempDir(async (dir) => {
    const path = join(dir, "damaged.json");
    await writeFile(path, "{ half");
    await assert.rejects(openJsonFile(path, {}));
  });
});
