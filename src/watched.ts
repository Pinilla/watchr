import { readFile, stat } from "node:fs/promises";
import type { Title } from "./titles.ts";

export type Watched = {
  has(title: Title): boolean;
  refresh(): Promise<void>;
};

type WatchedIds = { movies: ProviderIds[]; shows: ProviderIds[] };
type ProviderIds = { tmdb?: string; imdb?: string; tvdb?: string };

export async function openWatched(path: string): Promise<Watched> {
  let ids = new Set<string>();
  let readAt = 0;

  async function refresh() {
    const changedAt = await stat(path).then(
      (file) => file.mtimeMs,
      () => 0,
    );
    if (changedAt !== readAt) {
      ids = collectIds(JSON.parse(await readFile(path, "utf8")) as WatchedIds);
      readAt = changedAt;
    }
  }

  await refresh();
  return {
    refresh,
    has: (title) =>
      ids.has(title.key) ||
      ids.has(`imdb-${title.imdbId}`) ||
      ids.has(`${title.kind}-tvdb-${title.tvdbId}`),
  };
}

function collectIds({ movies, shows }: WatchedIds) {
  return new Set([
    ...movies.flatMap((item) => idsOf("movie", item)),
    ...shows.flatMap((item) => idsOf("tv", item)),
  ]);
}

function idsOf(kind: string, { tmdb, imdb, tvdb }: ProviderIds) {
  return [tmdb && `${kind}-${tmdb}`, imdb && `imdb-${imdb}`, tvdb && `${kind}-tvdb-${tvdb}`].filter(
    (id) => typeof id === "string",
  );
}
