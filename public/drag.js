const SWIPE_DISTANCE = 0.28;
const FLICK_SPEED = 0.6;
const FLICK_DISTANCE = 40;
const TILT_DEGREES = 14;
const FLY_MS = 220;

export function makeDraggable(node, { onSwiped }) {
  let start = null;

  function begin(event) {
    if (event.button === 0) {
      start = { x: event.clientX, time: event.timeStamp, pointerId: event.pointerId };
    }
  }

  function move(event) {
    if (!start || event.pointerId !== start.pointerId) {
      return;
    }
    const distance = event.clientX - start.x;
    if (Math.abs(distance) > 8 && !node.hasPointerCapture(event.pointerId)) {
      node.setPointerCapture(event.pointerId);
      node.classList.add("dragging");
    }
    if (node.classList.contains("dragging")) {
      place(node, distance);
    }
  }

  function end(event) {
    if (!start || event.pointerId !== start.pointerId) {
      return;
    }
    const answer = answerFor(event.clientX - start.x, event.timeStamp - start.time, node);
    start = null;
    node.classList.remove("dragging");
    if (answer) {
      onSwiped(answer);
    } else {
      place(node, 0);
    }
  }

  function cancel() {
    start = null;
    node.classList.remove("dragging");
    place(node, 0);
  }

  node.addEventListener("pointerdown", begin);
  node.addEventListener("pointermove", move);
  node.addEventListener("pointerup", end);
  node.addEventListener("pointercancel", cancel);
}

export function flyAway(node, answer) {
  const direction = { yes: 1, no: -1 }[answer] ?? 0;
  node.classList.add("leaving");
  if (direction === 0) {
    node.style.transform = "translateY(-120%)";
  } else {
    place(node, direction * window.innerWidth * 1.2);
  }
  setTimeout(() => node.remove(), FLY_MS);
}

function answerFor(distance, milliseconds, node) {
  const isFlick =
    Math.abs(distance) > FLICK_DISTANCE && Math.abs(distance) / milliseconds > FLICK_SPEED;
  if (!isFlick && Math.abs(distance) < node.offsetWidth * SWIPE_DISTANCE) {
    return null;
  }
  return distance > 0 ? "yes" : "no";
}

function place(node, distance) {
  const share = distance / node.offsetWidth;
  node.style.transform = distance
    ? `translateX(${distance}px) rotate(${share * TILT_DEGREES}deg)`
    : "";
  node.style.setProperty("--yes", Math.min(Math.max(share * 3, 0), 1));
  node.style.setProperty("--no", Math.min(Math.max(-share * 3, 0), 1));
}
