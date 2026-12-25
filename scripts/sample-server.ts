import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { openUsers } from "../src/users.ts";
import { startSampleTmdb } from "./sample-tmdb.ts";

const DATA = process.env.WATCHR_DATA ?? "data/sample";
const PASSWORD = "sample-password";
const STARTERS = [
  { kind: "tv", name: "Night Loop", year: 2017 },
  { kind: "movie", name: "First Contact Hour", year: 2016 },
];

await mkdir(DATA, { recursive: true });
await writeFile(join(DATA, "starters.json"), JSON.stringify(STARTERS));
const users = await openUsers(join(DATA, "users.json"));
await users.add("one", PASSWORD);
await users.add("two", PASSWORD);
const tmdb = await startSampleTmdb();
Object.assign(process.env, {
  WATCHR_DATA: DATA,
  TMDB_TOKEN: "sample",
  TMDB_URL: tmdb.url,
  POSTER_URL: tmdb.url,
  IMDB_RATINGS_URL: tmdb.ratingsUrl,
});
console.log(`Log in as one or two, with the password ${PASSWORD}`);
await import("../src/server.ts");
