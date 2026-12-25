import { join } from "node:path";
import { openCatalog } from "./catalog.ts";
import { buildDeck, isPositive } from "./deck.ts";
import { openImdbRatings } from "./imdb-ratings.ts";
import { openMatches, type Match } from "./matches.ts";
import { openStarters } from "./starters.ts";
import { openSwipes } from "./swipes.ts";
import type { Ending, Title, TitleKey } from "./titles.ts";
import type { Tmdb } from "./tmdb.ts";
import { openWatched } from "./watched.ts";

export type Card = {
  key: TitleKey;
  kind: string;
  name: string;
  year: string;
  minutes: number | null;
  seasons: number | null;
  ending: Ending | null;
  genres: string[];
  actors: string[];
  overview: string;
  poster: string;
  imdbId: string | null;
  imdbRating: number | null;
};
export type MatchCard = Card & Pick<Match, "isNew" | "ratings">;
type Failure = { error: string };

export type Watchr = {
  deck(username: string): Card[];
  swipe(username: string, key: TitleKey, body: unknown): Promise<Failure | { match: Card | null }>;
  undo(username: string, key: TitleKey): Promise<void>;
  matches(username: string): { toWatch: MatchCard[]; watched: MatchCard[] };
  countNewMatches(username: string): number;
  markMatchesSeen(username: string): Promise<void>;
  rateMatch(username: string, key: TitleKey, body: unknown): Promise<Failure | { rated: true }>;
  tend(): Promise<void>;
};

type Options = {
  dir: string;
  tmdb: Tmdb;
  household(): string[];
  posterUrl: string;
  imdbRatingsUrl?: string;
};

const CARDS_PER_REQUEST = 20;
const FEWEST_WAITING_CARDS = 60;
const MOST_PAGES_PER_VISIT = 5;
const GENRES_ON_CARD = 3;
const ACTORS_ON_CARD = 3;

export async function openWatchr(options: Options): Promise<Watchr> {
  const { dir, tmdb, household, posterUrl } = options;
  const catalog = await openCatalog({ dir, tmdb });
  const starters = await openStarters({ dir, tmdb });
  const swipes = await openSwipes(join(dir, "swipes.json"));
  const matches = await openMatches({ path: join(dir, "last-looks.json"), swipes, household });
  const watched = await openWatched(join(dir, "watched.json"));
  const imdb = await openImdbRatings({
    path: join(dir, "imdb-ratings.tsv.gz"),
    url: options.imdbRatingsUrl,
  });
  let tending: Promise<void> = Promise.resolve();
  let isTendQueued = false;

  function deckOf(username: string) {
    return buildDeck({
      titles: catalog.all(),
      starters: starters.keys(),
      mine: swipes.of(username),
      others: household()
        .filter((person) => person !== username)
        .map((person) => swipes.of(person)),
      isWatched: watched.has,
      imdbRating: (title) => imdb.of(title.imdbId),
      today: new Date().toISOString().slice(0, 10),
    });
  }

  function toCard(title: Title): Card {
    return {
      key: title.key,
      kind: title.kind,
      name: title.name,
      year: title.releaseDate.slice(0, 4),
      minutes: title.minutes,
      seasons: title.seasons,
      ending: title.ending ?? null,
      genres: title.genres.slice(0, GENRES_ON_CARD),
      actors: (title.actors ?? []).slice(0, ACTORS_ON_CARD),
      overview: title.overview,
      poster: posterUrl + title.posterPath,
      imdbId: title.imdbId,
      imdbRating: imdb.of(title.imdbId)?.average ?? null,
    };
  }

  function toMatchCards(found: Match[]): MatchCard[] {
    return found.flatMap(({ key, isNew, ratings }) => {
      const title = catalog.get(key);
      return title ? [{ ...toCard(title), isNew, ratings }] : [];
    });
  }

  function likedKeys() {
    const swiped = household().flatMap((person) =>
      Object.entries(swipes.of(person))
        .filter(([, swipe]) => isPositive(swipe))
        .map(([key]) => key as TitleKey),
    );
    return [...new Set([...starters.keys(), ...swiped])];
  }

  async function learnFromLiked() {
    const liked = likedKeys();
    await catalog.add(liked);
    await catalog.add(liked.flatMap((key) => catalog.get(key)?.similar ?? []));
  }

  async function widenShortDecks() {
    const isShort = (person: string) => deckOf(person).length < FEWEST_WAITING_CARDS;
    for (let page = 0; page < MOST_PAGES_PER_VISIT && household().some(isShort); page += 1) {
      await catalog.widen();
    }
  }

  async function tendOnce() {
    const jobs = [
      watched.refresh,
      starters.find,
      learnFromLiked,
      widenShortDecks,
      imdb.refresh,
      catalog.refreshOld,
    ];
    for (const job of jobs) {
      await job().catch((error) => console.error(error));
    }
  }

  return {
    deck: (username) => deckOf(username).slice(0, CARDS_PER_REQUEST).map(toCard),
    async swipe(username, key, body) {
      const title = catalog.get(key);
      if (!title) {
        return { error: "That title isn't in the catalog." };
      }
      const saved = await swipes.save(username, key, body);
      if ("error" in saved) {
        return saved;
      }
      return { match: matches.isMatch(key) ? toCard(title) : null };
    },
    undo: swipes.remove,
    matches: (username) => ({
      toWatch: toMatchCards(matches.toWatch(username)),
      watched: toMatchCards(matches.watched(username)),
    }),
    countNewMatches: matches.countNew,
    markMatchesSeen: matches.markSeen,
    async rateMatch(username, key, body) {
      if (!matches.isMatch(key)) {
        return { error: "That title isn't a match." };
      }
      const rated = await swipes.rate(username, key, body);
      return "error" in rated ? rated : { rated: true };
    },
    tend() {
      if (!isTendQueued) {
        isTendQueued = true;
        tending = tending.then(() => {
          isTendQueued = false;
          return tendOnce();
        });
      }
      return tending;
    },
  };
}
