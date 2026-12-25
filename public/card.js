import { element } from "./dom.js";

const MINUTES_PER_HOUR = 60;
const ENDING_WORDS = { ended: "ended", canceled: "canceled", running: "still going" };

export function createCard(card) {
  const overview = element("p", { className: "overview", textContent: card.overview });
  const node = element("article", { className: "card" }, [
    element("img", { className: "poster", src: card.poster, alt: "", draggable: false }),
    element("div", { className: "details" }, [
      element("h2", { textContent: card.name }),
      createFacts(card),
      element("p", { className: "genres", textContent: card.genres.join(", ") }),
      createActors(card),
      overview,
    ]),
    element("span", { className: "stamp stamp-yes", textContent: "Yes" }),
    element("span", { className: "stamp stamp-no", textContent: "No" }),
  ]);
  overview.addEventListener("click", () => node.classList.toggle("expanded"));
  return node;
}

export function createFacts(card) {
  const kind = card.kind === "tv" ? "TV show" : "Movie";
  const facts = [kind, card.year, createLength(card), card.imdbId && imdbLink(card)];
  return element("p", { className: "facts" }, separate(facts.filter(Boolean)));
}

function separate(facts) {
  return facts.flatMap((fact, position) => (position === 0 ? [fact] : [" · ", fact]));
}

export function createActors({ actors }) {
  return element("p", {
    className: "actors",
    textContent: `With ${actors.join(", ")}`,
    hidden: actors.length === 0,
  });
}

function imdbLink({ imdbId, imdbRating }) {
  return element("a", {
    className: "imdb",
    href: `https://www.imdb.com/title/${imdbId}/`,
    target: "_blank",
    rel: "noopener",
    draggable: false,
    textContent: imdbRating === null ? "IMDb" : `IMDb ${imdbRating.toFixed(1)}`,
  });
}

function createLength({ minutes, seasons, ending }) {
  if (ending === "complete") {
    return createEnding(ending, "Complete miniseries");
  }
  if (!seasons) {
    return minutes ? describeMinutes(minutes) : "";
  }
  const length = seasons === 1 ? "1 season" : `${seasons} seasons`;
  if (!ending) {
    return length;
  }
  return element("span", {}, [`${length}, `, createEnding(ending, ENDING_WORDS[ending])]);
}

function createEnding(ending, textContent) {
  return element("span", { className: `ending ending-${ending}`, textContent });
}

function describeMinutes(minutes) {
  const hours = Math.floor(minutes / MINUTES_PER_HOUR);
  const rest = minutes % MINUTES_PER_HOUR;
  return [hours && `${hours} h`, rest && `${rest} min`].filter(Boolean).join(" ");
}
