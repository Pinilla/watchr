import { openJsonFile } from "./json-file.ts";
import type { TitleKey } from "./titles.ts";

export type Rating = "liked" | "disliked";
export type Swipe = { answer: "yes" | "no" | "seen"; rating: Rating | null; at: string };
export type SwipesByKey = Partial<Record<TitleKey, Swipe>>;
export type Swipes = {
  of(username: string): SwipesByKey;
  save(username: string, key: TitleKey, body: unknown): Promise<{ error: string } | Swipe>;
  rate(username: string, key: TitleKey, body: unknown): Promise<{ error: string } | Swipe>;
  remove(username: string, key: TitleKey): Promise<void>;
};

export async function openSwipes(path: string): Promise<Swipes> {
  const file = await openJsonFile<Record<string, SwipesByKey>>(path, {});
  const nextTime = createIncreasingClock();

  function of(username: string) {
    return Object.hasOwn(file.get(), username) ? file.get()[username]! : {};
  }

  async function store(username: string, key: TitleKey, swipe: Swipe) {
    await file.set({ ...file.get(), [username]: { ...of(username), [key]: swipe } });
    return swipe;
  }

  return {
    of,
    async save(username, key, body) {
      const { answer, rating } = (body ?? {}) as { answer?: unknown; rating?: unknown };
      const at = nextTime();
      if (answer === "yes" || answer === "no") {
        return store(username, key, { answer, rating: null, at });
      }
      if (answer === "seen" && isRating(rating)) {
        return store(username, key, { answer, rating, at });
      }
      return { error: "Answer yes, no, or seen with a rating." };
    },
    async rate(username, key, body) {
      const { rating } = (body ?? {}) as { rating?: unknown };
      const swipe = of(username)[key];
      if (!swipe || !isRating(rating)) {
        return { error: "Rate a title you've swiped as liked or disliked." };
      }
      return store(username, key, { ...swipe, rating });
    },
    async remove(username, key) {
      const { [key]: _removed, ...kept } = of(username);
      await file.set({ ...file.get(), [username]: kept });
    },
  };
}

function createIncreasingClock() {
  let last = 0;
  return () => {
    last = Math.max(Date.now(), last + 1);
    return new Date(last).toISOString();
  };
}

function isRating(value: unknown): value is Rating {
  return value === "liked" || value === "disliked";
}
