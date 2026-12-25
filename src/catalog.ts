import { join } from "node:path";
import { openJsonFile } from "./json-file.ts";
import type { Title, TitleKey } from "./titles.ts";
import type { Tmdb } from "./tmdb.ts";

export type Catalog = {
  all(): Title[];
  get(key: TitleKey): Title | null;
  add(keys: TitleKey[]): Promise<void>;
  widen(): Promise<void>;
  refreshOld(): Promise<void>;
};

type Titles = Partial<Record<TitleKey, Title>>;
type Options = { dir: string; tmdb: Tmdb };

const FETCHES_AT_ONCE = 8;
const DAY_MS = 24 * 3600_000;
const MAX_AGE_MS = 150 * DAY_MS;
const RUNNING_SHOW_MAX_AGE_MS = 14 * DAY_MS;

export async function openCatalog({ dir, tmdb }: Options): Promise<Catalog> {
  const titles = await openJsonFile<Titles>(join(dir, "titles.json"), {});
  const pages = await openJsonFile<{ next: number }>(join(dir, "well-rated.json"), { next: 1 });
  const missing = new Set<TitleKey>();

  async function fetchAll(keys: TitleKey[]) {
    const fetched: Titles = {};
    const waiting = [...new Set(keys)];
    async function fetchNext() {
      for (let key = waiting.pop(); key; key = waiting.pop()) {
        const title = await tmdb.title(key);
        if (title) {
          fetched[key] = title;
        } else {
          missing.add(key);
        }
      }
    }
    const results = await Promise.allSettled(Array.from({ length: FETCHES_AT_ONCE }, fetchNext));
    if (Object.keys(fetched).length > 0) {
      await titles.set({ ...titles.get(), ...fetched });
    }
    throwFirstFailure(results);
  }

  async function add(keys: TitleKey[]) {
    await fetchAll(keys.filter((key) => !titles.get()[key] && !missing.has(key)));
  }

  return {
    all: () => Object.values(titles.get()),
    get: (key) => titles.get()[key] ?? null,
    add,
    async widen() {
      const page = pages.get().next;
      await add([...(await tmdb.wellRated("movie", page)), ...(await tmdb.wellRated("tv", page))]);
      await pages.set({ next: page + 1 });
    },
    async refreshOld() {
      const old = Object.values(titles.get()).filter(isOld);
      await fetchAll(old.map((title) => title.key));
    },
  };
}

function isOld(title: Title) {
  const lacksNewerDetails = title.actors === undefined || title.ending === undefined;
  const maxAgeMs = title.ending === "running" ? RUNNING_SHOW_MAX_AGE_MS : MAX_AGE_MS;
  return lacksNewerDetails || Date.parse(title.fetchedAt) < Date.now() - maxAgeMs;
}

function throwFirstFailure(results: PromiseSettledResult<void>[]) {
  const failure = results.find((result) => result.status === "rejected");
  if (failure) {
    throw failure.reason;
  }
}
