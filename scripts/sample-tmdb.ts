import { createServer } from "node:http";
import { once } from "node:events";
import type { AddressInfo } from "node:net";
import { gzipSync } from "node:zlib";

type Sample = {
  id: number;
  kind: "movie" | "tv";
  name: string;
  year: number;
  length: number;
  genres: string[];
  keywords: string[];
  overview: string;
};

const SAMPLES: Sample[] = [
  sample(
    1,
    "tv",
    "Night Loop",
    2017,
    3,
    "Drama, Mystery",
    "time travel, small town",
    "Two children vanish from a small town, and the search leads four families back through the same 33 years.",
  ),
  sample(
    2,
    "movie",
    "First Contact Hour",
    2016,
    116,
    "Science Fiction, Drama",
    "alien, language",
    "A linguist has days to learn the language of visitors who don't see time the way we do.",
  ),
  sample(
    3,
    "movie",
    "The Long Dream",
    2010,
    148,
    "Science Fiction, Action",
    "dream, heist",
    "A thief who steals ideas from dreams is asked to plant one instead.",
  ),
  sample(
    4,
    "movie",
    "Dinner Party Comet",
    2014,
    89,
    "Science Fiction, Thriller",
    "parallel universe, dinner party",
    "Eight friends at dinner lose power as a comet passes, then notice that the only lit house nearby is their own.",
  ),
  sample(
    5,
    "movie",
    "Same Day Again",
    2020,
    90,
    "Comedy, Romance",
    "time loop, wedding",
    "Two wedding guests are stuck in the same day, and only one of them wants to get out.",
  ),
  sample(
    6,
    "movie",
    "Moon Base Alone",
    2009,
    97,
    "Science Fiction, Drama",
    "moon, isolation",
    "Two weeks before his three-year shift ends, a lunar miner finds he isn't alone.",
  ),
  sample(
    7,
    "tv",
    "Vacation Mystery",
    2022,
    2,
    "Comedy, Mystery",
    "resort, time travel",
    "A couple's anniversary trip turns into an investigation of a case that is fifteen years old.",
  ),
  sample(
    8,
    "tv",
    "3:33",
    2022,
    3,
    "Drama, Mystery",
    "nightmare, detective",
    "Every night she wakes at exactly 3:33. Then her name turns up in a murder case.",
  ),
  sample(
    9,
    "movie",
    "The Paper Detective",
    2019,
    131,
    "Comedy, Mystery",
    "whodunit, family",
    "A mystery writer dies on his birthday, and every one of his relatives had a reason.",
  ),
  sample(
    10,
    "movie",
    "Ledger Season",
    2011,
    134,
    "Drama",
    "baseball, statistics",
    "A baseball manager with no money builds a team out of players nobody else wants.",
  ),
  sample(
    11,
    "tv",
    "Below the Silo",
    2023,
    2,
    "Drama, Science Fiction",
    "dystopia, underground",
    "Ten thousand people live underground, and asking to go outside is the last thing anyone does.",
  ),
  sample(
    12,
    "movie",
    "Red Cabin",
    2021,
    95,
    "Horror",
    "gore, cabin",
    "This one is tagged as gory, so it should never appear on a card.",
  ),
  sample(
    13,
    "movie",
    "Stunt Double",
    2024,
    126,
    "Action, Comedy",
    "stuntman, hollywood",
    "A retired stuntman goes looking for a missing movie star and finds a much worse stunt.",
  ),
  sample(
    14,
    "tv",
    "Panel Points",
    2015,
    17,
    "Comedy",
    "comedian, competition",
    "Five comedians do pointless tasks for points that are, against all reason, taken very seriously.",
  ),
  sample(
    15,
    "movie",
    "The Quiet Orbit",
    2013,
    91,
    "Science Fiction, Thriller",
    "space, survival",
    "After an accident, two astronauts have ninety minutes of air and no way to call home.",
  ),
  sample(
    16,
    "movie",
    "Clockmaker's Daughter",
    2014,
    97,
    "Science Fiction, Thriller",
    "time travel, paradox",
    "An agent on his last job chases the one criminal who has always been a step ahead of him in time.",
  ),
];
const POSTER_COLORS = ["#24476b", "#5b2a4d", "#1f5c4d", "#7a3b1d", "#3b3578", "#6b2430"];
const VOTES = 25_000;
const SHOW_STATUSES: Record<number, { status: string; type: string }> = {
  7: { status: "Canceled", type: "Scripted" },
  8: { status: "Ended", type: "Scripted" },
  11: { status: "Ended", type: "Miniseries" },
  14: { status: "Returning Series", type: "Scripted" },
};
const SAMPLE_CAST = [
  { name: "Third Lead", order: 2 },
  { name: "First Lead", order: 0 },
  { name: "Second Lead", order: 1 },
  { name: "Small Part", order: 3 },
];

export async function startSampleTmdb() {
  const server = createServer((req, res) => {
    const url = new URL(req.url ?? "/", "http://localhost");
    if (url.pathname.endsWith(".svg")) {
      res.writeHead(200, { "content-type": "image/svg+xml" });
      res.end(posterOf(Number(url.pathname.replace(/\D/g, ""))));
    } else if (url.pathname === "/ratings") {
      res.end(gzipSync(ratingsFile()));
    } else {
      const body = answer(url);
      res.writeHead(body ? 200 : 404, { "content-type": "application/json" });
      res.end(JSON.stringify(body ?? {}));
    }
  });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const url = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  return { url, ratingsUrl: `${url}/ratings`, close: () => server.close() };
}

function sample(
  id: number,
  kind: Sample["kind"],
  name: string,
  year: number,
  length: number,
  genres: string,
  keywords: string,
  overview: string,
): Sample {
  return {
    id,
    kind,
    name,
    year,
    length,
    genres: genres.split(", "),
    keywords: keywords.split(", "),
    overview,
  };
}

function answer(url: URL) {
  const [, action, detail] = url.pathname.split("/");
  if (action === "discover") {
    return { results: url.searchParams.get("page") === "1" ? ofKind(detail) : [] };
  }
  if (action === "search") {
    const query = url.searchParams.get("query");
    return { results: ofKind(detail).filter((item) => item.name === query) };
  }
  const found = ofKind(action).find((item) => item.id === Number(detail));
  return found && detailsOf(found);
}

function ofKind(kind: string | undefined) {
  return SAMPLES.filter((item) => item.kind === kind);
}

function detailsOf(item: Sample) {
  const isMovie = item.kind === "movie";
  const keywords = item.keywords.map((name) => ({ name }));
  const date = `${item.year}-06-01`;
  return {
    id: item.id,
    ...(isMovie
      ? { title: item.name, release_date: date, runtime: item.length }
      : {
          name: item.name,
          first_air_date: date,
          number_of_seasons: item.length,
          ...SHOW_STATUSES[item.id],
        }),
    genres: item.genres.map((name) => ({ name })),
    overview: item.overview,
    poster_path: `/poster-${item.id}.svg`,
    vote_average: 7.5,
    vote_count: VOTES,
    external_ids: { imdb_id: imdbIdOf(item) },
    keywords: isMovie ? { keywords } : { results: keywords },
    [isMovie ? "credits" : "aggregate_credits"]: { cast: SAMPLE_CAST },
    recommendations: {
      results: SAMPLES.filter((other) => other !== item && other.genres[0] === item.genres[0]).map(
        (other) => ({ id: other.id, media_type: other.kind }),
      ),
    },
  };
}

function imdbIdOf(item: Sample) {
  return `tt${1000 + item.id}`;
}

function ratingsFile() {
  const lines = SAMPLES.map(
    (item) => `${imdbIdOf(item)}\t${(7 + (item.id % 15) / 10).toFixed(1)}\t${VOTES}`,
  );
  return ["tconst\taverageRating\tnumVotes", ...lines].join("\n");
}

function posterOf(id: number) {
  const name = SAMPLES.find((item) => item.id === id)?.name ?? "";
  const words = name
    .split(" ")
    .map((word, line) => `<text x="40" y="${560 + line * 72}">${word}</text>`);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 500 750"><rect width="500" height="750" fill="${POSTER_COLORS[id % POSTER_COLORS.length]}"/><circle cx="340" cy="230" r="150" fill="#fff" opacity=".16"/><g fill="#fff" font-family="sans-serif" font-size="64" font-weight="700">${words.join("")}</g></svg>`;
}
