import type { IncomingMessage } from "node:http";
import { ok, problem, readJson, type Reply } from "./http.ts";
import type { createLogin } from "./login.ts";
import { isTitleKey, type TitleKey } from "./titles.ts";
import type { Watchr } from "./watchr.ts";

type Request = { req: IncomingMessage; username: string; key: TitleKey };
type Route = { method: string; path: RegExp; handle(request: Request): Promise<Reply> };
type Parts = { login: ReturnType<typeof createLogin>; watchr: Watchr; onSwipe(): void };

export function createApi({ login, watchr, onSwipe }: Parts) {
  const routes: Route[] = [
    { method: "GET", path: /^\/api\/me$/, handle: describeMe },
    {
      method: "GET",
      path: /^\/api\/deck$/,
      handle: async ({ username }) => ok({ cards: watchr.deck(username) }),
    },
    { method: "PUT", path: /^\/api\/swipes\/([a-z0-9-]+)$/, handle: saveSwipe },
    { method: "DELETE", path: /^\/api\/swipes\/([a-z0-9-]+)$/, handle: undoSwipe },
    {
      method: "GET",
      path: /^\/api\/matches$/,
      handle: async ({ username }) => ok(watchr.matches(username)),
    },
    { method: "POST", path: /^\/api\/matches\/seen$/, handle: markMatchesSeen },
    { method: "PUT", path: /^\/api\/matches\/([a-z0-9-]+)\/rating$/, handle: rateMatch },
  ];

  async function describeMe({ username }: Request) {
    return ok({ username, newMatches: watchr.countNewMatches(username) });
  }

  async function saveSwipe({ req, username, key }: Request) {
    const result = await watchr.swipe(username, key, await readJson(req));
    onSwipe();
    return resultReply(result);
  }

  async function undoSwipe({ username, key }: Request) {
    await watchr.undo(username, key);
    return ok({ undone: true });
  }

  async function markMatchesSeen({ username }: Request) {
    await watchr.markMatchesSeen(username);
    return ok({ seen: true });
  }

  async function rateMatch({ req, username, key }: Request) {
    return resultReply(await watchr.rateMatch(username, key, await readJson(req)));
  }

  async function logIn(req: IncomingMessage) {
    const result = await login.attempt(req, await readJson(req));
    if ("error" in result) {
      return problem(result.status, result.error);
    }
    return ok({ username: result.username }, { "set-cookie": result.cookie });
  }

  async function routeForUser(req: IncomingMessage, url: URL) {
    const username = login.userOf(req);
    if (!username) {
      return problem(401, "Log in first.");
    }
    for (const route of routes) {
      const match = route.path.exec(url.pathname);
      if (!match || route.method !== req.method) {
        continue;
      }
      const key = match[1] ?? "";
      if (key !== "" && !isTitleKey(key)) {
        return problem(400, "That isn't a title.");
      }
      return route.handle({ req, username, key: key as TitleKey });
    }
    return problem(404, "not found");
  }

  return async function handleApi(req: IncomingMessage, url: URL): Promise<Reply> {
    if (url.pathname === "/api/login" && req.method === "POST") {
      return logIn(req);
    }
    if (url.pathname === "/api/logout" && req.method === "POST") {
      return ok({ loggedOut: true }, { "set-cookie": login.logoutCookie(req) });
    }
    return routeForUser(req, url);
  };
}

function resultReply(result: object): Reply {
  if ("error" in result) {
    return problem(400, String(result.error));
  }
  return ok(result);
}
