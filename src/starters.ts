import { join } from "node:path";
import { openJsonFile } from "./json-file.ts";
import type { Kind, TitleKey } from "./titles.ts";
import type { Tmdb } from "./tmdb.ts";

export type Starters = {
  keys(): TitleKey[];
  find(): Promise<void>;
};

type Starter = { kind: Kind; name: string; year: number };
type Options = { dir: string; tmdb: Tmdb };

export async function openStarters({ dir, tmdb }: Options): Promise<Starters> {
  const wanted = await openJsonFile<Starter[]>(join(dir, "starters.json"), []);
  const found = await openJsonFile<Record<string, TitleKey>>(join(dir, "starter-keys.json"), {});

  return {
    keys: () => wanted.get().flatMap((starter) => found.get()[nameOf(starter)] ?? []),
    async find() {
      for (const starter of wanted.get().filter((item) => !found.get()[nameOf(item)])) {
        const key = await tmdb.search(starter.kind, starter.name, starter.year);
        if (key) {
          await found.set({ ...found.get(), [nameOf(starter)]: key });
        } else {
          console.warn(`TMDB has no ${nameOf(starter)}`);
        }
      }
    },
  };
}

function nameOf({ kind, name, year }: Starter) {
  return `${kind} ${name} (${year})`;
}
