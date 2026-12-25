import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { randomBytes } from "node:crypto";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { createApi } from "./api.ts";
import { createFileServer, ok, problem, sendReply } from "./http.ts";
import { createLogin } from "./login.ts";
import { createTmdb } from "./tmdb.ts";
import { openUsers } from "./users.ts";
import { openWatchr } from "./watchr.ts";

const HOST = process.env.HOST ?? "127.0.0.1";
const PORT = Number(process.env.PORT ?? 3600);
const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const DATA = process.env.WATCHR_DATA ?? join(ROOT, "data");
const TMDB_TOKEN = process.env.TMDB_TOKEN ?? "";
const POSTER_URL = process.env.POSTER_URL ?? "https://image.tmdb.org/t/p/w500";
const HOUR_MS = 3600_000;

await mkdir(DATA, { recursive: true });
const users = await openUsers(join(DATA, "users.json"));
const watchr = await openWatchr({
  dir: DATA,
  tmdb: createTmdb({ token: TMDB_TOKEN, url: process.env.TMDB_URL }),
  household: users.names,
  posterUrl: POSTER_URL,
  imdbRatingsUrl: process.env.IMDB_RATINGS_URL,
});
const login = createLogin(users, await loadSecret(join(DATA, "secret")));
const handleApi = createApi({ login, watchr, onSwipe: tend });
const serveFile = createFileServer({
  dir: join(ROOT, "public"),
  imageOrigin: new URL(POSTER_URL).origin,
});

async function loadSecret(path: string) {
  try {
    return await readFile(path);
  } catch {
    const secret = randomBytes(32);
    await writeFile(path, secret, { mode: 0o600 });
    return secret;
  }
}

async function handle(req: IncomingMessage, res: ServerResponse) {
  const url = new URL(req.url ?? "/", "http://localhost");
  if (url.pathname === "/healthz") {
    sendReply(res, ok({ ok: true }));
  } else if (url.pathname.startsWith("/api/")) {
    sendReply(res, await handleApi(req, url));
  } else if (req.method === "GET" || req.method === "HEAD") {
    await serveFile(res, url.pathname === "/" ? "index.html" : url.pathname.slice(1));
  } else {
    sendReply(res, problem(405, "method not allowed"));
  }
}

function handleSafely(req: IncomingMessage, res: ServerResponse) {
  handle(req, res).catch((error) => {
    console.error(error);
    if (!res.headersSent) {
      sendReply(res, problem(400, "bad request"));
    }
  });
}

function tend() {
  if (TMDB_TOKEN) {
    void watchr.tend();
  }
}

createServer(handleSafely).listen(PORT, HOST, () =>
  console.log(`watchr on http://${HOST}:${PORT}`),
);
if (!TMDB_TOKEN) {
  console.warn("TMDB_TOKEN isn't set, so no titles will load.");
}
tend();
setInterval(tend, HOUR_MS);
