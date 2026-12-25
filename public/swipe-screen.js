import { request } from "./api.js";
import { createCard } from "./card.js";
import { askRating, askWithDialog, byId } from "./dom.js";
import { flyAway, makeDraggable } from "./drag.js";

const FEWEST_CARDS = 6;
const CARDS_SHOWN = 2;
const KEY_ANSWERS = { ArrowLeft: "no", ArrowRight: "yes" };

export function createSwipeScreen({ onError, onMatchesChanged }) {
  let cards = [];
  let answered = [];
  let nodes = new Map();
  let saving = Promise.resolve();

  async function load() {
    await saving;
    const { cards: dealt } = await request("GET", "/api/deck");
    const held = new Set([...cards, ...answered].map((card) => card.key));
    cards = [...cards, ...dealt.filter((card) => !held.has(card.key))];
    render();
  }

  function clear() {
    cards = [];
    answered = [];
    render();
  }

  function render() {
    const shown = cards.slice(0, CARDS_SHOWN);
    for (const [key, node] of nodes) {
      if (!shown.some((card) => card.key === key)) {
        node.remove();
        nodes.delete(key);
      }
    }
    for (const card of shown) {
      if (!nodes.has(card.key)) {
        nodes.set(card.key, createDraggableCard(card));
      }
    }
    byId("stack").prepend(...shown.map((card) => nodes.get(card.key)).reverse());
    showControls();
  }

  function createDraggableCard(card) {
    const node = createCard(card);
    makeDraggable(node, { onSwiped: (answer) => settle(card, { answer }) });
    return node;
  }

  function showControls() {
    byId("empty").hidden = cards.length > 0;
    byId("undo").disabled = answered.length === 0;
    for (const id of ["no", "yes", "seen"]) {
      byId(id).disabled = cards.length === 0;
    }
  }

  function settle(card, body) {
    flyAway(nodes.get(card.key), body.answer);
    nodes.delete(card.key);
    cards = cards.filter((other) => other !== card);
    answered.push(card);
    render();
    save(card, body);
  }

  function save(card, body) {
    saving = saving
      .then(() => request("PUT", `/api/swipes/${card.key}`, body))
      .then(({ match }) => {
        if (match) {
          celebrate(match);
        }
        if (cards.length < FEWEST_CARDS) {
          load().catch(onError);
        }
      })
      .catch((error) => {
        putBack(card);
        onError(error);
      });
  }

  function putBack(card) {
    answered = answered.filter((other) => other !== card);
    cards = [card, ...cards];
    render();
  }

  async function celebrate(match) {
    onMatchesChanged();
    byId("match-poster").src = match.poster;
    byId("match-name").textContent = match.name;
    if ((await askWithDialog("match-dialog")) === "matches") {
      location.hash = "#matches";
    }
  }

  async function answerSeen() {
    const card = cards[0];
    const rating = await askRating(card.name);
    if (rating && cards[0] === card) {
      settle(card, { answer: "seen", rating });
    }
  }

  async function undo() {
    const card = answered.at(-1);
    if (!card) {
      return;
    }
    putBack(card);
    saving = saving.then(() => request("DELETE", `/api/swipes/${card.key}`)).catch(onError);
    await saving;
    onMatchesChanged();
  }

  function answerWithKey(event) {
    const answer = KEY_ANSWERS[event.key];
    if (answer && cards[0] && !byId("swipe").hidden && !document.querySelector("dialog[open]")) {
      settle(cards[0], { answer });
    }
  }

  byId("no").addEventListener("click", () => settle(cards[0], { answer: "no" }));
  byId("yes").addEventListener("click", () => settle(cards[0], { answer: "yes" }));
  byId("seen").addEventListener("click", () => answerSeen().catch(onError));
  byId("undo").addEventListener("click", () => undo().catch(onError));
  byId("try-again").addEventListener("click", () => load().catch(onError));
  document.addEventListener("keydown", answerWithKey);

  return { load, clear };
}
