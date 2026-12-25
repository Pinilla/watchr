import type { ImdbRating } from "./imdb-ratings.ts";
import type { Swipe, SwipesByKey } from "./swipes.ts";
import { isGory, isReleased, type Title, type TitleKey } from "./titles.ts";

export type DeckInput = {
  titles: Title[];
  starters: TitleKey[];
  mine: SwipesByKey;
  others: SwipesByKey[];
  isWatched(title: Title): boolean;
  imdbRating(title: Title): ImdbRating | null;
  today: string;
};

type Weights = Map<string, number>;

const STARTER_WEIGHT = 2;
const LIKED_WEIGHT = 3;
const YES_WEIGHT = 1;
const NO_WEIGHT = -0.4;
const DISLIKED_WEIGHT = -2;
const TASTE_SHARE = 3;
const RATING_SHARE = 1.2;
const TYPICAL_RATING = 6.8;
const VOTES_TO_TRUST = 2000;
const LONG_MOVIE_MINUTES = 130;
const LONG_MOVIE_PENALTY = 0.5;
const WANTED_CARD_EVERY = 3;

export function buildDeck(input: DeckInput): Title[] {
  const candidates = input.titles.filter((title) => canShow(title, input));
  const ranked = rank(candidates, input);
  const isWanted = (title: Title) =>
    input.others.some((swipes) => swipes[title.key]?.answer === "yes");
  return interleave(
    ranked.filter((title) => !isWanted(title)),
    ranked.filter(isWanted),
  );
}

export function isPositive(swipe: Swipe) {
  return weightOf(swipe) > 0;
}

function canShow(title: Title, { mine, starters, isWatched, today }: DeckInput) {
  return (
    !mine[title.key] &&
    !starters.includes(title.key) &&
    title.posterPath !== null &&
    title.overview !== "" &&
    !title.adult &&
    isReleased(title, today) &&
    !isGory(title) &&
    !isWatched(title)
  );
}

function rank(candidates: Title[], input: DeckInput) {
  const tasteOf = createTaste(input);
  const scored = candidates.map((title) => ({
    title,
    score: tasteOf(title) + ratingScore(title, input) - lengthPenalty(title),
  }));
  return scored.sort((a, b) => b.score - a.score).map(({ title }) => title);
}

function createTaste({ titles, starters, mine }: DeckInput) {
  const weights = titleWeights(starters, mine);
  const byKey = new Map(titles.map((title) => [title.key as string, title]));
  const similar = similarityWeights(weights, byKey);
  const traits = traitWeights(weights, byKey, countTraits(titles));
  const total = [...weights.values()].reduce((sum, weight) => sum + Math.abs(weight), 0);
  const scale = TASTE_SHARE / Math.sqrt(Math.max(total, 1));
  return (title: Title) =>
    scale * ((similar.get(title.key) ?? 0) + traitScore(traitsOf(title), traits));
}

function titleWeights(starters: TitleKey[], mine: SwipesByKey): Weights {
  const weights: Weights = new Map(starters.map((key) => [key, STARTER_WEIGHT]));
  for (const [key, swipe] of Object.entries(mine)) {
    weights.set(key, weightOf(swipe));
  }
  return weights;
}

function weightOf({ answer, rating }: Swipe) {
  if (rating) {
    return rating === "liked" ? LIKED_WEIGHT : DISLIKED_WEIGHT;
  }
  return answer === "yes" ? YES_WEIGHT : NO_WEIGHT;
}

function similarityWeights(weights: Weights, byKey: Map<string, Title>) {
  const similar: Weights = new Map();
  for (const [key, weight] of weights) {
    const listed = byKey.get(key)?.similar ?? [];
    listed.forEach((other, position) =>
      addTo(similar, other, weight * (1 - position / (2 * listed.length))),
    );
  }
  return similar;
}

function traitWeights(weights: Weights, byKey: Map<string, Title>, counts: Weights) {
  const traits: Weights = new Map();
  for (const [key, weight] of weights) {
    const title = byKey.get(key);
    for (const trait of title ? traitsOf(title) : []) {
      addTo(traits, trait, weight / Math.sqrt(counts.get(trait)!));
    }
  }
  return traits;
}

function traitScore(own: string[], traits: Weights) {
  const sum = own.reduce((total, trait) => total + (traits.get(trait) ?? 0), 0);
  return sum / Math.sqrt(Math.max(own.length, 1));
}

function countTraits(titles: Title[]) {
  const counts: Weights = new Map();
  for (const trait of titles.flatMap(traitsOf)) {
    addTo(counts, trait, 1);
  }
  return counts;
}

function traitsOf(title: Title) {
  return [
    ...title.genres.map((genre) => `genre ${genre}`),
    ...title.keywords.map((keyword) => `keyword ${keyword}`),
  ];
}

function addTo(weights: Weights, key: string, amount: number) {
  weights.set(key, (weights.get(key) ?? 0) + amount);
}

function ratingScore(title: Title, { imdbRating }: DeckInput) {
  const imdb = imdbRating(title);
  const average = imdb?.average ?? title.votes.average;
  const votes = imdb?.votes ?? title.votes.count;
  const trusted = (average * votes + TYPICAL_RATING * VOTES_TO_TRUST) / (votes + VOTES_TO_TRUST);
  return RATING_SHARE * (trusted - TYPICAL_RATING);
}

function lengthPenalty(title: Title) {
  const isLong = title.kind === "movie" && (title.minutes ?? 0) > LONG_MOVIE_MINUTES;
  return isLong ? LONG_MOVIE_PENALTY : 0;
}

function interleave(rest: Title[], wanted: Title[]) {
  const deck: Title[] = [];
  let nextRest = 0;
  let nextWanted = 0;
  while (nextRest < rest.length || nextWanted < wanted.length) {
    const isWantedTurn = deck.length % WANTED_CARD_EVERY === WANTED_CARD_EVERY - 1;
    const takeWanted = nextWanted < wanted.length && (isWantedTurn || nextRest >= rest.length);
    if (takeWanted) {
      deck.push(wanted[nextWanted]!);
      nextWanted += 1;
    } else {
      deck.push(rest[nextRest]!);
      nextRest += 1;
    }
  }
  return deck;
}
