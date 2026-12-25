export type Kind = "movie" | "tv";
export type TitleKey = `${Kind}-${number}`;
export type Ending = "complete" | "ended" | "canceled" | "running";

export type Title = {
  key: TitleKey;
  kind: Kind;
  name: string;
  releaseDate: string;
  minutes: number | null;
  seasons: number | null;
  ending?: Ending | null;
  genres: string[];
  keywords: string[];
  actors?: string[];
  overview: string;
  posterPath: string | null;
  imdbId: string | null;
  tvdbId: number | null;
  votes: { average: number; count: number };
  adult: boolean;
  similar: TitleKey[];
  fetchedAt: string;
};

const KEY_PATTERN = /^(movie|tv)-[1-9]\d*$/;
const GORY_KEYWORD =
  /\b(gore|gory|splatter|slasher|zombies?|undead|cannibal\w*|dismember\w*|mutilat\w*|disembowel\w*|brutality|body horror|torture porn|extreme violence)\b/i;

export function titleKey(kind: Kind, id: number): TitleKey {
  return `${kind}-${id}`;
}

export function isTitleKey(text: string): text is TitleKey {
  return KEY_PATTERN.test(text);
}

export function splitKey(key: TitleKey): { kind: Kind; id: number } {
  const [kind, id] = key.split("-");
  return { kind: kind as Kind, id: Number(id) };
}

export function isGory(title: Title) {
  return title.keywords.some((keyword) => GORY_KEYWORD.test(keyword));
}

export function isReleased(title: Title, today: string) {
  return title.releaseDate !== "" && title.releaseDate <= today;
}
