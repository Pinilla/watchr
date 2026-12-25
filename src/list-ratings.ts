import { join } from "node:path";
import { openJsonFile } from "./json-file.ts";
import type { SwipesByKey } from "./swipes.ts";
import type { Title, TitleKey } from "./titles.ts";

const DATA = process.env.WATCHR_DATA ?? "data";

const titles = await openJsonFile<Partial<Record<TitleKey, Title>>>(join(DATA, "titles.json"), {});
const swipes = await openJsonFile<Record<string, SwipesByKey>>(join(DATA, "swipes.json"), {});

for (const [username, swiped] of Object.entries(swipes.get())) {
  const lines = Object.entries(swiped)
    .sort(([, a], [, b]) => b.at.localeCompare(a.at))
    .map(([key, swipe]) => describe(titles.get()[key as TitleKey], swipe));
  console.log(`## ${username}: ${lines.length}`);
  console.log(lines.join("\n") + "\n");
}

function describe(title: Title | undefined, { answer, rating, at }: SwipesByKey[TitleKey] & {}) {
  const name = `${title?.name ?? "unknown"} (${title?.releaseDate.slice(0, 4) ?? "-"})`;
  return `${at.slice(0, 10)}  ${title?.kind ?? "-"}  ${name}  ${rating ?? answer}`;
}
