import { NextResponse, type NextRequest } from "next/server";

import {
  ACCESS_COOKIE,
  BACKEND_UNAVAILABLE,
  BACKEND_URL,
  REFRESH_COOKIE,
  clearAuthCookies,
  isExpiring,
  refreshTokens,
  setAuthCookies,
  type TokenPair,
} from "@/lib/server/auth-cookies";

/**
 * Same-origin proxy to the Django API: `/api/backend/<path>` → `<backend>/api/v1/<path>`.
 * Attaches the access token from the httpOnly cookie, transparently refreshes it,
 * and streams the response body through untouched (works for SSE).
 */

const FORWARDED_REQUEST_HEADERS = ["accept", "content-type", "accept-language", "last-event-id"];
const DROPPED_RESPONSE_HEADERS = [
  "content-encoding",
  "content-length",
  "transfer-encoding",
  "connection",
];

async function forward(req: NextRequest, path: string[], access?: string, body?: ArrayBuffer) {
  const target = new URL(`${BACKEND_URL}/api/v1/${path.map(encodeURIComponent).join("/")}/`);
  target.search = req.nextUrl.search;

  const headers = new Headers();
  for (const name of FORWARDED_REQUEST_HEADERS) {
    const value = req.headers.get(name);
    if (value) headers.set(name, value);
  }
  if (access) headers.set("authorization", `Bearer ${access}`);
  const forwardedFor = req.headers.get("x-forwarded-for");
  if (forwardedFor) headers.set("x-forwarded-for", forwardedFor);

  return fetch(target, {
    method: req.method,
    headers,
    body: body && body.byteLength ? body : undefined,
    cache: "no-store",
    redirect: "manual",
    signal: req.signal,
  });
}

async function handle(req: NextRequest, ctx: RouteContext<"/api/backend/[...path]">) {
  const { path } = await ctx.params;
  const refresh = req.cookies.get(REFRESH_COOKIE)?.value;
  let access = req.cookies.get(ACCESS_COOKIE)?.value;
  let rotated: TokenPair | null = null;
  let loggedOut = false;

  if (isExpiring(access) && refresh) {
    rotated = await refreshTokens(refresh);
    access = rotated?.access;
    loggedOut = !rotated;
  }

  const body = req.method === "GET" || req.method === "HEAD" ? undefined : await req.arrayBuffer();

  let upstream: Response;
  try {
    upstream = await forward(req, path, access, body);
    if (upstream.status === 401 && refresh && !rotated) {
      rotated = await refreshTokens(refresh);
      if (rotated) upstream = await forward(req, path, rotated.access, body);
      else loggedOut = true;
    }
  } catch (error) {
    if (req.signal.aborted) return new NextResponse(null, { status: 499 });
    console.error("Backend proxy error", (error as Error).message);
    return NextResponse.json(BACKEND_UNAVAILABLE, { status: 503 });
  }

  const headers = new Headers(upstream.headers);
  for (const name of DROPPED_RESPONSE_HEADERS) headers.delete(name);
  if (headers.get("content-type")?.includes("text/event-stream")) {
    headers.set("Cache-Control", "no-cache, no-transform");
    headers.set("X-Accel-Buffering", "no");
  }

  const response = new NextResponse(upstream.body, { status: upstream.status, headers });
  if (rotated) setAuthCookies(response, rotated);
  else if (loggedOut) clearAuthCookies(response);
  return response;
}

export const GET = handle;
export const POST = handle;
export const PUT = handle;
export const PATCH = handle;
export const DELETE = handle;

// Chat answers stream through this proxy and can run for a minute or more (tool calls +
// itinerary generation); give serverless hosts (e.g. Vercel) room before they cut the stream.
export const maxDuration = 300;
