import type { IncomingMessage, ServerResponse } from "node:http";
import { readFile } from "node:fs/promises";
import { extname, join } from "node:path";

export type Reply = { status: number; body: unknown; headers?: Record<string, string> };

const MAX_BODY_BYTES = 10_000;
const FILE_NAME_PATTERN = /^[a-z0-9-]+\.[a-z0-9]+$/;
const FILE_TYPES: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".svg": "image/svg+xml",
  ".webmanifest": "application/manifest+json",
  ".png": "image/png",
};

export function ok(body: unknown, headers?: Record<string, string>): Reply {
  return { status: 200, body, headers };
}

export function problem(status: number, error: string): Reply {
  return { status, body: { error } };
}

export async function readJson(req: IncomingMessage): Promise<unknown> {
  if (!(req.headers["content-type"] ?? "").startsWith("application/json")) {
    throw new Error("expected JSON");
  }
  return JSON.parse(await readBody(req));
}

export function sendReply(res: ServerResponse, reply: Reply) {
  res.writeHead(reply.status, {
    "content-type": "application/json",
    "cache-control": "no-store",
    ...reply.headers,
  });
  res.end(JSON.stringify(reply.body));
}

export function createFileServer({ dir, imageOrigin }: { dir: string; imageOrigin: string }) {
  const contentSecurityPolicy = `default-src 'self'; img-src 'self' data: ${imageOrigin}`;

  return async function serveFile(res: ServerResponse, name: string) {
    const body = FILE_NAME_PATTERN.test(name)
      ? await readFile(join(dir, name)).catch(() => null)
      : null;
    if (!body) {
      sendReply(res, problem(404, "not found"));
      return;
    }
    res.writeHead(200, {
      "content-type": FILE_TYPES[extname(name)] ?? "application/octet-stream",
      "cache-control": "no-cache",
      "content-security-policy": contentSecurityPolicy,
      "x-content-type-options": "nosniff",
      "referrer-policy": "no-referrer",
    });
    res.end(body);
  };
}

async function readBody(req: IncomingMessage) {
  let size = 0;
  const chunks: Buffer[] = [];
  for await (const chunk of req) {
    size += chunk.length;
    if (size > MAX_BODY_BYTES) {
      throw new Error("too large");
    }
    chunks.push(chunk);
  }
  return Buffer.concat(chunks).toString("utf8");
}
