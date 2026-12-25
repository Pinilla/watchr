import { setTimeout as wait } from "node:timers/promises";
import { splitKey, titleKey, type Ending, type Kind, type Title, type TitleKey } from "./titles.ts";

export type Tmdb = {
  title(key: TitleKey): Promise<Title | null>;
  search(kind: Kind, name: string, year: number): Promise<TitleKey | null>;
  wellRated(kind: Kind, page: number): Promise<TitleKey[]>;
};

type Options = { token: string; url?: string };
type Listed = { id: number; media_type?: string };
type Details = {
  id: number;
  title?: string;
  name?: string;
  release_date?: string;
  first_air_date?: string;
  runtime?: number;
  number_of_seasons?: number;
  status?: string;
  type?: string;
  genres: { name: string }[];
  overview?: string;
  poster_path?: string | null;
  vote_average: number;
  vote_count: number;
  adult?: boolean;
  external_ids?: { imdb_id?: string | null; tvdb_id?: number | null };
  keywords?: { keywords?: { name: string }[]; results?: { name: string }[] };
  recommendations?: { results: Listed[] };
  credits?: Credits;
  aggregate_credits?: Credits;
};
type Credits = { cast: { name: string; order: number }[] };

const DEFAULT_URL = "https://api.themoviedb.org/3";
const YEAR_PARAMETER = { movie: "year", tv: "first_air_date_year" };
const WELL_RATED = { sort_by: "vote_count.desc", "vote_average.gte": "7", include_adult: "false" };
const DETAILS = {
  movie: { append_to_response: "external_ids,keywords,recommendations,credits" },
  tv: { append_to_response: "external_ids,keywords,recommendations,aggregate_credits" },
};
const ACTORS_KEPT = 10;
const TIMEOUT_MS = 15_000;
const MAX_TRIES = 4;
const DEFAULT_RETRY_SECONDS = 2;

export function createTmdb({ token, url = DEFAULT_URL }: Options): Tmdb {
  async function get<T>(path: string, parameters: Record<string, string>): Promise<T | null> {
    const address = `${url}${path}?${new URLSearchParams({ language: "en-US", ...parameters })}`;
    for (let attempt = 1; ; attempt += 1) {
      const response = await fetch(address, {
        headers: { authorization: `Bearer ${token}`, accept: "application/json" },
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      if (response.ok) {
        return (await response.json()) as T;
      }
      if (response.status === 404) {
        return null;
      }
      if (response.status !== 429 || attempt === MAX_TRIES) {
        throw new Error(`TMDB answered ${response.status} for ${path}`);
      }
      await wait(retryDelayMs(response));
    }
  }

  return {
    async title(key) {
      const { kind, id } = splitKey(key);
      const details = await get<Details>(`/${kind}/${id}`, DETAILS[kind]);
      return details && toTitle(kind, details);
    },
    async search(kind, name, year) {
      const parameters = { query: name, [YEAR_PARAMETER[kind]]: String(year) };
      const found = await get<{ results: Listed[] }>(`/search/${kind}`, parameters);
      return keysOf(kind, found?.results ?? [])[0] ?? null;
    },
    async wellRated(kind, page) {
      const parameters = { ...WELL_RATED, page: String(page) };
      const found = await get<{ results: Listed[] }>(`/discover/${kind}`, parameters);
      return keysOf(kind, found?.results ?? []);
    },
  };
}

function retryDelayMs(response: Response) {
  return 1000 * (Number(response.headers.get("retry-after")) || DEFAULT_RETRY_SECONDS);
}

function toTitle(kind: Kind, details: Details): Title {
  return {
    key: titleKey(kind, details.id),
    kind,
    name: details.title ?? details.name ?? "",
    releaseDate: details.release_date ?? details.first_air_date ?? "",
    minutes: details.runtime || null,
    seasons: details.number_of_seasons || null,
    ending: kind === "tv" ? endingOf(details) : null,
    genres: details.genres.map((genre) => genre.name),
    keywords: keywordNames(details),
    actors: actorNames(details),
    overview: details.overview ?? "",
    posterPath: details.poster_path ?? null,
    imdbId: details.external_ids?.imdb_id || null,
    tvdbId: details.external_ids?.tvdb_id || null,
    votes: { average: details.vote_average, count: details.vote_count },
    adult: details.adult ?? false,
    similar: keysOf(kind, details.recommendations?.results ?? []),
    fetchedAt: new Date().toISOString(),
  };
}

function endingOf({ status, type }: Details): Ending {
  if (status === "Canceled") {
    return "canceled";
  }
  if (status === "Ended") {
    return type === "Miniseries" ? "complete" : "ended";
  }
  return "running";
}

function keywordNames(details: Details) {
  const listed = details.keywords?.keywords ?? details.keywords?.results ?? [];
  return listed.map((keyword) => keyword.name);
}

function actorNames(details: Details) {
  const { cast } = details.credits ?? details.aggregate_credits ?? { cast: [] };
  return cast
    .toSorted((a, b) => a.order - b.order)
    .slice(0, ACTORS_KEPT)
    .map((actor) => actor.name);
}

function keysOf(kind: Kind, listed: Listed[]) {
  return listed.map((item) => titleKey(kindOf(item, kind), item.id));
}

function kindOf(item: Listed, fallback: Kind): Kind {
  return item.media_type === "movie" || item.media_type === "tv" ? item.media_type : fallback;
}
