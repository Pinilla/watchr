import { test } from "node:test";
import assert from "node:assert/strict";
import { join } from "node:path";
import { setTimeout as wait } from "node:timers/promises";
import { openMatches, type Matches } from "../src/matches.ts";
import { openSwipes, type Swipes } from "../src/swipes.ts";
import { withTempDir } from "./helpers.ts";

const KEY = "movie-1";
const YES = { answer: "yes" };

async function withHousehold(
  people: string[],
  run: (swipes: Swipes, matches: Matches) => Promise<void>,
) {
  await withTempDir(async (dir) => {
    const swipes = await openSwipes(join(dir, "swipes.json"));
    await run(
      swipes,
      await openMatches({ path: join(dir, "looks.json"), swipes, household: () => people }),
    );
  });
}

async function bothSayYes(swipes: Swipes) {
  await swipes.save("one", KEY, YES);
  await swipes.save("two", KEY, YES);
}

test("a title is a match only once both said yes", async () => {
  await withHousehold(["one", "two"], async (swipes, matches) => {
    await swipes.save("one", KEY, YES);
    assert.equal(matches.isMatch(KEY), false);
    await swipes.save("two", KEY, YES);
    assert.equal(matches.isMatch(KEY), true);
  });
});

test("one person alone never makes a match", async () => {
  await withHousehold(["one"], async (swipes, matches) => {
    await swipes.save("one", KEY, YES);
    assert.equal(matches.isMatch(KEY), false);
  });
});

test("a match is new only to the person who swiped first", async () => {
  await withHousehold(["one", "two"], async (swipes, matches) => {
    await bothSayYes(swipes);
    assert.equal(matches.countNew("one"), 1);
    assert.equal(matches.countNew("two"), 0);
  });
});

test("a match stops being new after looking at the matches", async () => {
  await withHousehold(["one", "two"], async (swipes, matches) => {
    await bothSayYes(swipes);
    await wait(5);
    await matches.markSeen("one");
    assert.equal(matches.countNew("one"), 0);
  });
});

test("rating a match moves it to watched for both", async () => {
  await withHousehold(["one", "two"], async (swipes, matches) => {
    await bothSayYes(swipes);
    await swipes.rate("one", KEY, { rating: "liked" });
    assert.deepEqual(matches.toWatch("two"), []);
    assert.deepEqual(matches.watched("two")[0]!.ratings, { one: "liked", two: null });
  });
});

test("undoing a yes takes the match away", async () => {
  await withHousehold(["one", "two"], async (swipes, matches) => {
    await bothSayYes(swipes);
    await swipes.remove("two", KEY);
    assert.deepEqual(matches.toWatch("one"), []);
  });
});

test("seen needs a rating", async () => {
  await withHousehold(["one", "two"], async (swipes) => {
    assert.ok("error" in (await swipes.save("one", KEY, { answer: "seen" })));
    assert.deepEqual(swipes.of("one"), {});
  });
});
