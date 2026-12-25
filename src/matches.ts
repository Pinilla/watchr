import { openJsonFile } from "./json-file.ts";
import type { Rating, Swipes } from "./swipes.ts";
import type { TitleKey } from "./titles.ts";

export type Match = {
  key: TitleKey;
  matchedAt: string;
  isNew: boolean;
  ratings: Record<string, Rating | null>;
};
export type Matches = {
  isMatch(key: TitleKey): boolean;
  toWatch(username: string): Match[];
  watched(username: string): Match[];
  countNew(username: string): number;
  markSeen(username: string): Promise<void>;
};

type Options = { path: string; swipes: Swipes; household(): string[] };

const FEWEST_PEOPLE = 2;

export async function openMatches({ path, swipes, household }: Options): Promise<Matches> {
  const lastLooks = await openJsonFile<Record<string, string>>(path, {});

  function isMatch(key: TitleKey) {
    const people = household();
    return (
      people.length >= FEWEST_PEOPLE &&
      people.every((person) => swipes.of(person)[key]?.answer === "yes")
    );
  }

  function describe(key: TitleKey, username: string): Match {
    const people = household();
    const matchedAt = people
      .map((person) => swipes.of(person)[key]!.at)
      .sort()
      .at(-1)!;
    return {
      key,
      matchedAt,
      isNew: isNewTo(username, key, matchedAt),
      ratings: Object.fromEntries(people.map((person) => [person, swipes.of(person)[key]!.rating])),
    };
  }

  function isNewTo(username: string, key: TitleKey, matchedAt: string) {
    const madeTheMatch = swipes.of(username)[key]!.at === matchedAt;
    return !madeTheMatch && matchedAt > (lastLooks.get()[username] ?? "");
  }

  function all(username: string) {
    return (Object.keys(swipes.of(username)) as TitleKey[])
      .filter(isMatch)
      .map((key) => describe(key, username))
      .sort((a, b) => b.matchedAt.localeCompare(a.matchedAt));
  }

  function toWatch(username: string) {
    return all(username).filter((match) => !isWatched(match));
  }

  return {
    isMatch,
    toWatch,
    watched: (username) => all(username).filter(isWatched),
    countNew: (username) => toWatch(username).filter((match) => match.isNew).length,
    async markSeen(username) {
      await lastLooks.set({ ...lastLooks.get(), [username]: new Date().toISOString() });
    },
  };
}

function isWatched(match: Match) {
  return Object.values(match.ratings).some((rating) => rating !== null);
}
