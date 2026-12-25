import { test } from "node:test";
import assert from "node:assert/strict";
import { writeFile } from "node:fs/promises";
import { join } from "node:path";
import { openCatalog } from "../src/catalog.ts";
import type { Title, TitleKey } from "../src/titles.ts";
import type { Tmdb } from "../src/tmdb.ts";
import { withTempDir } from "./helpers.ts";

const DAY_MS = 24 * 3600_000;

function saved(key: TitleKey, daysOld: number, changes: Partial<Title> = {}): Partial<Title> {
  const fetchedAt = new Date(Date.now() - daysOld * DAY_MS).toISOString();
  return { key, actors: [], ending: null, fetchedAt, ...changes };
}

async function refreshedKeys(titles: Partial<Title>[]) {
  const fetched: TitleKey[] = [];
  const tmdb = {
    async title(key: TitleKey) {
      fetched.push(key);
      return saved(key, 0) as Title;
    },
  } as Tmdb;
  await withTempDir(async (dir) => {
    const byKey = Object.fromEntries(titles.map((title) => [title.key, title]));
    await writeFile(join(dir, "titles.json"), JSON.stringify(byKey));
    await (await openCatalog({ dir, tmdb })).refreshOld();
  });
  return fetched;
}

test("titles fetched more than 150 days ago are fetched again", async () => {
  assert.deepEqual(await refreshedKeys([saved("movie-1", 151), saved("movie-2", 149)]), [
    "movie-1",
  ]);
});

test("shows still going are fetched again after 14 days, to notice an ending", async () => {
  const titles = [
    saved("tv-1", 15, { ending: "running" }),
    saved("tv-2", 13, { ending: "running" }),
    saved("tv-3", 15, { ending: "ended" }),
  ];
  assert.deepEqual(await refreshedKeys(titles), ["tv-1"]);
});

test("titles saved before the app kept actors are fetched again", async () => {
  assert.deepEqual(await refreshedKeys([saved("movie-1", 1, { actors: undefined })]), ["movie-1"]);
});
