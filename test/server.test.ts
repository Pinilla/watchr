import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { spawn, type ChildProcess } from "node:child_process";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { once } from "node:events";
import { setTimeout as wait } from "node:timers/promises";
import { startSampleTmdb } from "../scripts/sample-tmdb.ts";
import { openUsers } from "../src/users.ts";

const PORT = 38_000 + Math.floor(Math.random() * 1000);
const BASE = `http://127.0.0.1:${PORT}`;
const PASSWORD = "sample-password";
let dataDir = "";
let server: ChildProcess;
let tmdb: Awaited<ReturnType<typeof startSampleTmdb>>;
let one = "";
let two = "";

before(async () => {
  dataDir = await mkdtemp(join(tmpdir(), "watchr-server-"));
  const users = await openUsers(join(dataDir, "users.json"));
  await users.add("one", PASSWORD);
  await users.add("two", PASSWORD);
  await writeFile(
    join(dataDir, "starters.json"),
    JSON.stringify([{ kind: "tv", name: "Night Loop", year: 2017 }]),
  );
  tmdb = await startSampleTmdb();
  server = spawn(process.execPath, ["src/server.ts"], {
    env: {
      ...process.env,
      PORT: String(PORT),
      WATCHR_DATA: dataDir,
      TMDB_TOKEN: "sample",
      TMDB_URL: tmdb.url,
      POSTER_URL: tmdb.url,
      IMDB_RATINGS_URL: tmdb.ratingsUrl,
    },
    stdio: ["ignore", "pipe", "inherit"],
  });
  await once(server.stdout!, "data");
  one = await logIn("one");
  two = await logIn("two");
  await waitForRatedCards();
});

after(async () => {
  server.kill();
  await once(server, "exit");
  tmdb.close();
  await rm(dataDir, { recursive: true });
});

async function logIn(username: string, password = PASSWORD) {
  const response = await fetch(`${BASE}/api/login`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ username, password }),
  });
  return (response.headers.get("set-cookie") ?? "").split(";")[0]!;
}

async function call(cookie: string, method: string, path: string, body?: unknown) {
  const response = await fetch(`${BASE}${path}`, {
    method,
    headers: { cookie, ...(body === undefined ? {} : { "content-type": "application/json" }) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  return { status: response.status, body: await response.json() };
}

async function deckOf(cookie: string) {
  return (await call(cookie, "GET", "/api/deck")).body.cards;
}

async function waitForRatedCards() {
  for (let attempt = 0; attempt < 100; attempt += 1) {
    const cards = await deckOf(one);
    if (cards.length > 0 && cards[0].imdbRating !== null) {
      return;
    }
    await wait(50);
  }
  throw new Error("no cards appeared");
}

test("cards carry what the page shows, and leave out the starter and the gory title", async () => {
  const names = (await deckOf(one)).map((card: { name: string }) => card.name);
  assert.ok(names.includes("Vacation Mystery"));
  assert.ok(!names.includes("Night Loop"));
  assert.ok(!names.includes("Red Cabin"));
});

test("movie and show cards carry the IMDb id and the three leads in billing order", async () => {
  const cards = await deckOf(one);
  for (const kind of ["movie", "tv"]) {
    const card = cards.find((other: { kind: string }) => other.kind === kind);
    assert.match(card.imdbId, /^tt\d+$/);
    assert.deepEqual(card.actors, ["First Lead", "Second Lead", "Third Lead"]);
  }
});

test("show cards say whether the show was canceled, ended, or is still going", async () => {
  const cards: { key: string; ending: string | null }[] = await deckOf(one);
  const endingOf = (key: string) => cards.find((card) => card.key === key)!.ending;
  assert.equal(endingOf("tv-7"), "canceled");
  assert.equal(endingOf("tv-8"), "ended");
  assert.equal(endingOf("tv-11"), "complete");
  assert.equal(endingOf("tv-14"), "running");
  assert.equal(endingOf("movie-6"), null);
});

test("a swiped title leaves only that person's deck", async () => {
  await call(one, "PUT", "/api/swipes/movie-13", { answer: "no" });
  const hasTitle = (cards: { key: string }[]) => cards.some((card) => card.key === "movie-13");
  assert.equal(hasTitle(await deckOf(one)), false);
  assert.equal(hasTitle(await deckOf(two)), true);
});

test("undo puts a title back in the deck", async () => {
  await call(one, "PUT", "/api/swipes/movie-10", { answer: "no" });
  await call(one, "DELETE", "/api/swipes/movie-10");
  assert.ok((await deckOf(one)).some((card: { key: string }) => card.key === "movie-10"));
});

test("the second yes answers with the match, and the first person gets a badge", async () => {
  const first = await call(one, "PUT", "/api/swipes/movie-4", { answer: "yes" });
  const second = await call(two, "PUT", "/api/swipes/movie-4", { answer: "yes" });
  assert.equal(first.body.match, null);
  assert.equal(second.body.match.name, "Dinner Party Comet");
  assert.equal((await call(one, "GET", "/api/me")).body.newMatches, 1);
  assert.equal((await call(one, "GET", "/api/matches")).body.toWatch[0].key, "movie-4");
});

test("only a match can be rated from the matches page", async () => {
  const result = await call(one, "PUT", "/api/matches/movie-6/rating", { rating: "liked" });
  assert.equal(result.status, 400);
});

test("a title that isn't in the catalog can't be swiped", async () => {
  assert.equal((await call(one, "PUT", "/api/swipes/movie-999", { answer: "yes" })).status, 400);
  assert.equal((await call(one, "PUT", "/api/swipes/nonsense", { answer: "yes" })).status, 400);
});

test("the API needs a login, and a forged cookie doesn't count", async () => {
  assert.equal((await call("", "GET", "/api/deck")).status, 401);
  assert.equal((await call("watchr=one.forged", "GET", "/api/deck")).status, 401);
  assert.equal(await logIn("one", "wrong-password"), "");
});
