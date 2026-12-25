import { request } from "./api.js";
import { createActors, createFacts } from "./card.js";
import { askRating, byId, element } from "./dom.js";

const RATING_WORDS = { liked: "liked it", disliked: "didn't like it" };

export function createMatchesScreen({ getUsername, onError, onMatchesChanged }) {
  async function open() {
    await refresh();
    await request("POST", "/api/matches/seen");
    onMatchesChanged();
  }

  async function refresh() {
    const { toWatch, watched } = await request("GET", "/api/matches");
    byId("no-matches").hidden = toWatch.length + watched.length > 0;
    byId("watched-section").hidden = watched.length === 0;
    byId("to-watch").replaceChildren(...toWatch.map(createToWatchItem));
    byId("watched").replaceChildren(...watched.map(createWatchedItem));
  }

  function createToWatchItem(match) {
    return createItem(match, [
      createButton("We watched it", "secondary", () => rate(match)),
      createButton("Remove", "link", () => remove(match)),
    ]);
  }

  function createWatchedItem(match) {
    const verdicts = Object.entries(match.ratings)
      .filter(([, rating]) => rating)
      .map(([person, rating]) => `${person} ${RATING_WORDS[rating]}`);
    const label = match.ratings[getUsername()] ? "Change my rating" : "Rate it";
    return createItem(match, [
      element("p", { className: "verdicts", textContent: verdicts.join(", ") }),
      createButton(label, "link", () => rate(match)),
    ]);
  }

  function createItem(match, actions) {
    const heading = element("h3", { textContent: match.name });
    if (match.isNew) {
      heading.append(element("span", { className: "badge", textContent: "New" }));
    }
    return element("li", { className: "match" }, [
      element("img", { src: match.poster, alt: "", loading: "lazy" }),
      element("div", {}, [
        heading,
        createFacts(match),
        createActors(match),
        element("p", { className: "overview", textContent: match.overview }),
        element("div", { className: "actions" }, actions),
      ]),
    ]);
  }

  function createButton(label, className, action) {
    const button = element("button", { textContent: label, className });
    button.addEventListener("click", () => action().catch(onError));
    return button;
  }

  async function rate(match) {
    const rating = await askRating(match.name);
    if (rating) {
      await request("PUT", `/api/matches/${match.key}/rating`, { rating });
      await refresh();
    }
  }

  async function remove(match) {
    await request("PUT", `/api/swipes/${match.key}`, { answer: "no" });
    await refresh();
  }

  return { open };
}
