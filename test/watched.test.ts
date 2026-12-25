import { test } from "node:test";
import assert from "node:assert/strict";
import { writeFile } from "node:fs/promises";
import { join } from "node:path";
import type { Title } from "../src/titles.ts";
import { openWatched } from "../src/watched.ts";
import { withTempDir } from "./helpers.ts";

const WATCHED = { movies: [{ tmdb: "10" }, { imdb: "tt20" }], shows: [{ tvdb: "30" }] };

function title(changes: Partial<Title>) {
  return { key: "movie-1", kind: "movie", imdbId: null, tvdbId: null, ...changes } as Title;
}

test("a title is watched when its TMDB, IMDb or TVDB id is in the list", async () => {
  await withTempDir(async (dir) => {
    const path = join(dir, "watched.json");
    await writeFile(path, JSON.stringify(WATCHED));
    const watched = await openWatched(path);
    assert.ok(watched.has(title({ key: "movie-10" })));
    assert.ok(watched.has(title({ imdbId: "tt20" })));
    assert.ok(watched.has(title({ key: "tv-1", kind: "tv", tvdbId: 30 })));
  });
});

test("a show with a watched movie's TMDB id isn't watched", async () => {
  await withTempDir(async (dir) => {
    const path = join(dir, "watched.json");
    await writeFile(path, JSON.stringify(WATCHED));
    assert.equal((await openWatched(path)).has(title({ key: "tv-10", kind: "tv" })), false);
  });
});

test("nothing is watched when there's no list, until one appears", async () => {
  await withTempDir(async (dir) => {
    const path = join(dir, "watched.json");
    const watched = await openWatched(path);
    assert.equal(watched.has(title({ key: "movie-10" })), false);
    await writeFile(path, JSON.stringify(WATCHED));
    await watched.refresh();
    assert.ok(watched.has(title({ key: "movie-10" })));
  });
});
