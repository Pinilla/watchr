import { LoggedOut, request } from "./api.js";
import { byId } from "./dom.js";
import { createMatchesScreen } from "./matches-screen.js";
import { createSwipeScreen } from "./swipe-screen.js";
import { showToast } from "./toast.js";

const VIEWS = ["login", "swipe", "matches"];

let username = "";

const swipeScreen = createSwipeScreen({ onError: reportError, onMatchesChanged: refreshBadge });
const matchesScreen = createMatchesScreen({
  getUsername: () => username,
  onError: reportError,
  onMatchesChanged: refreshBadge,
});

function showView(name) {
  for (const view of VIEWS) {
    byId(view).hidden = view !== name;
  }
}

function reportError(error) {
  if (error instanceof LoggedOut) {
    showView("login");
    return;
  }
  console.error(error);
  showToast(error.message);
}

async function loadAccount() {
  const me = await request("GET", "/api/me");
  username = me.username;
  byId("account-name").textContent = me.username;
  showBadge(me.newMatches);
}

function showBadge(count) {
  byId("match-badge").textContent = count;
  byId("match-badge").hidden = count === 0;
}

function refreshBadge() {
  loadAccount().catch(reportError);
}

function route() {
  if (location.hash === "#matches") {
    showView("matches");
    matchesScreen.open().catch(reportError);
  } else {
    showView("swipe");
    swipeScreen.load().catch(reportError);
  }
}

async function enter() {
  await loadAccount();
  route();
}

async function logIn(event) {
  event.preventDefault();
  byId("login-error").textContent = "";
  try {
    await request("POST", "/api/login", {
      username: byId("username").value.trim(),
      password: byId("password").value,
    });
    byId("password").value = "";
    await enter();
  } catch (error) {
    byId("login-error").textContent = error.message;
  }
}

async function logOut() {
  await request("POST", "/api/logout");
  swipeScreen.clear();
  history.replaceState(null, "", location.pathname);
  showView("login");
}

function refreshWhenShown() {
  if (document.visibilityState === "visible" && byId("login").hidden) {
    refreshBadge();
  }
}

window.addEventListener("hashchange", route);
document.addEventListener("visibilitychange", refreshWhenShown);
byId("login-form").addEventListener("submit", logIn);
byId("log-out").addEventListener("click", () => logOut().catch(reportError));
enter().catch(reportError);
