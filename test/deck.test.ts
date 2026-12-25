import { test } from "node:test";
import assert from "node:assert/strict";
import { buildDeck, type DeckInput } from "../src/deck.ts";
import { titleKey, type Title } from "../src/titles.ts";

const TODAY = "2026-12-24";

function movie(id: number, changes: Partial<Title> = {}): Title {
  return {
    key: titleKey("movie", id),
    kind: "movie",
    name: `Movie ${id}`,
    releaseDate: "2020-01-01",
    minutes: 100,
    seasons: null,
    genres: [],
    keywords: [],
    overview: "Something happens.",
    posterPath: "/poster.jpg",
    imdbId: null,
    tvdbId: null,
    votes: { average: 7, count: 5000 },
    adult: false,
    similar: [],
    fetchedAt: "2026-12-24T00:00:00.000Z",
    ...changes,
  };
}

function deckIds(changes: Partial<DeckInput>) {
  const deck = buildDeck({
    titles: [],
    starters: [],
    mine: {},
    others: [],
    isWatched: () => false,
    imdbRating: () => null,
    today: TODAY,
    ...changes,
  });
  return deck.map((title) => Number(title.key.split("-")[1]));
}

function swiped(answer: "yes" | "no" | "seen", rating: "liked" | "disliked" | null = null) {
  return { answer, rating, at: "2026-12-24T00:00:00.000Z" };
}

test("titles tagged as gory never show", () => {
  assert.deepEqual(deckIds({ titles: [movie(1, { keywords: ["Gore"] }), movie(2)] }), [2]);
});

test("titles with a word such as zombie or cannibal in a tag count as gory", () => {
  const titles = [
    movie(1, { keywords: ["zombie apocalypse"] }),
    movie(2, { keywords: ["cannibalism"] }),
    movie(3, { keywords: ["gorilla"] }),
  ];
  assert.deepEqual(deckIds({ titles }), [3]);
});

test("titles that aren't out yet never show", () => {
  const titles = [
    movie(1, { releaseDate: "2027-01-01" }),
    movie(2, { releaseDate: "" }),
    movie(3, { releaseDate: TODAY }),
  ];
  assert.deepEqual(deckIds({ titles }), [3]);
});

test("titles watched in Emby never show", () => {
  const titles = [movie(1), movie(2)];
  assert.deepEqual(deckIds({ titles, isWatched: (title) => title.key === "movie-1" }), [2]);
});

test("titles without a poster or a description never show", () => {
  const titles = [movie(1, { posterPath: null }), movie(2, { overview: "" }), movie(3)];
  assert.deepEqual(deckIds({ titles }), [3]);
});

test("titles already swiped and starter titles don't show", () => {
  const titles = [movie(1), movie(2), movie(3)];
  assert.deepEqual(
    deckIds({ titles, mine: { "movie-1": swiped("no") }, starters: ["movie-2"] }),
    [3],
  );
});

test("titles similar to a starter come first", () => {
  const titles = [movie(1), movie(2), movie(3), movie(9, { similar: ["movie-3"] })];
  assert.equal(deckIds({ titles, starters: ["movie-9"] })[0], 3);
});

test("titles that share a theme with one you liked come before the rest", () => {
  const titles = [
    movie(1, { keywords: ["wedding"] }),
    movie(2, { keywords: ["time travel"] }),
    movie(9, { keywords: ["time travel"] }),
  ];
  assert.deepEqual(deckIds({ titles, mine: { "movie-9": swiped("seen", "liked") } }), [2, 1]);
});

test("titles that share a theme with one you disliked come after the rest", () => {
  const titles = [
    movie(1, { keywords: ["wedding"] }),
    movie(2, { keywords: ["baseball"] }),
    movie(9, { keywords: ["wedding"] }),
  ];
  assert.deepEqual(deckIds({ titles, mine: { "movie-9": swiped("seen", "disliked") } }), [2, 1]);
});

test("the higher IMDb rating comes first when taste says nothing", () => {
  const titles = [movie(1, { imdbId: "tt1" }), movie(2, { imdbId: "tt2" })];
  const imdbRating = (title: Title) => ({
    average: title.imdbId === "tt2" ? 8.5 : 6,
    votes: 100_000,
  });
  assert.deepEqual(deckIds({ titles, imdbRating }), [2, 1]);
});

test("a long movie comes after an equal shorter one", () => {
  assert.deepEqual(deckIds({ titles: [movie(1, { minutes: 170 }), movie(2)] }), [2, 1]);
});

test("a title the other person wants is every third card", () => {
  const titles = [
    ...[1, 2, 3, 4, 5].map((id) => movie(id, { votes: { average: 9, count: 90_000 } })),
    movie(8),
    movie(9),
  ];
  const others = [{ "movie-8": swiped("yes"), "movie-9": swiped("yes") }];
  const deck = deckIds({ titles, others });
  assert.deepEqual([deck[2], deck[5]], [8, 9]);
});
