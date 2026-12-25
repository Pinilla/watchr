import { createReadStream, createWriteStream } from "node:fs";
import { rename, stat } from "node:fs/promises";
import { createInterface } from "node:readline";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import { createGunzip } from "node:zlib";

export type ImdbRating = { average: number; votes: number };
export type ImdbRatings = {
  of(imdbId: string | null): ImdbRating | null;
  refresh(): Promise<void>;
};

type Options = { path: string; url?: string };

const DEFAULT_URL = "https://datasets.imdbws.com/title.ratings.tsv.gz";
const MAX_AGE_MS = 7 * 24 * 3600_000;
const FEWEST_VOTES = 500;

export async function openImdbRatings({ path, url = DEFAULT_URL }: Options): Promise<ImdbRatings> {
  let ratings = await readRatings(path).catch(() => new Map<string, ImdbRating>());

  return {
    of: (imdbId) => (imdbId ? (ratings.get(imdbId) ?? null) : null),
    async refresh() {
      if (ratings.size > 0 && (await ageMs(path)) < MAX_AGE_MS) {
        return;
      }
      const downloaded = `${path}.tmp`;
      await download(url, downloaded);
      ratings = await readRatings(downloaded);
      await rename(downloaded, path);
    },
  };
}

async function ageMs(path: string) {
  const { mtimeMs } = await stat(path);
  return Date.now() - mtimeMs;
}

async function download(url: string, path: string) {
  const response = await fetch(url);
  if (!response.ok || !response.body) {
    throw new Error(`IMDb answered ${response.status} for its ratings file`);
  }
  await pipeline(Readable.fromWeb(response.body as never), createWriteStream(path));
}

async function readRatings(path: string) {
  const ratings = new Map<string, ImdbRating>();
  await pipeline(createReadStream(path), createGunzip(), async (text) => {
    for await (const line of createInterface({ input: Readable.from(text) })) {
      const [imdbId, average, votes] = line.split("\t");
      if (Number(votes) >= FEWEST_VOTES) {
        ratings.set(imdbId!, { average: Number(average), votes: Number(votes) });
      }
    }
  });
  return ratings;
}
