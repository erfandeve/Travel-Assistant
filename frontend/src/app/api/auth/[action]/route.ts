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
 * Auth endpoints of the BFF:
 *   POST /api/auth/login | /api/auth/register  → sets httpOnly cookies, returns { user }
 *   POST /api/auth/logout                      → revokes refresh token, clears cookies
 *   POST /api/auth/become-business             → role user → business_owner, new cookies
 *   POST /api/auth/change-password             → new cookies; other devices are signed out
 *   GET  /api/auth/session                     → { user } or { user: null }
 */

async function backendJson(path: string, init: RequestInit) {
  const res = await fetch(`${BACKEND_URL}/api/v1${path}`, {
    ...init,
    headers: { "Content-Type": "application/json", Accept: "application/json", ...init.headers },
    cache: "no-store",
  });
  const body = await res.json().catch(() => ({}));
  return { res, body };
}

async function credentialsFlow(req: NextRequest, path: "/auth/login/" | "/auth/register/") {
  const payload = await req.text();
  try {
    const { res, body } = await backendJson(path, { method: "POST", body: payload });
    if (!res.ok) return NextResponse.json(body, { status: res.status });
    const response = NextResponse.json({ user: body.user }, { status: res.status });
    setAuthCookies(response, { access: body.access, refresh: body.refresh });
    return response;
  } catch {
    return NextResponse.json(BACKEND_UNAVAILABLE, { status: 503 });
  }
}

export async function POST(req: NextRequest, ctx: RouteContext<"/api/auth/[action]">) {
  const { action } = await ctx.params;
  if (action === "login") return credentialsFlow(req, "/auth/login/");
  if (action === "register") return credentialsFlow(req, "/auth/register/");
  if (action === "become-business" || action === "change-password") {
    // Role change returns fresh tokens (new role claim) that must replace the cookies.
    let access = req.cookies.get(ACCESS_COOKIE)?.value;
    const refresh = req.cookies.get(REFRESH_COOKIE)?.value;
    let rotated: TokenPair | null = null;
    if (isExpiring(access) && refresh) {
      rotated = await refreshTokens(refresh);
      access = rotated?.access;
    }
    if (!access)
      return NextResponse.json(
        { detail: "ابتدا وارد شوید.", code: "not_authenticated" },
        { status: 401 },
      );
    try {
      const { res, body } = await backendJson(`/auth/${action}/`, {
        method: "POST",
        headers: { Authorization: `Bearer ${access}` },
        body: action === "change-password" ? await req.text() : undefined,
      });
      if (!res.ok) return NextResponse.json(body, { status: res.status });
      const response = NextResponse.json(
        action === "change-password" ? { detail: body.detail } : { user: body.user },
      );
      setAuthCookies(response, { access: body.access, refresh: body.refresh });
      return response;
    } catch {
      return NextResponse.json(BACKEND_UNAVAILABLE, { status: 503 });
    }
  }
  if (action === "logout") {
    const refresh = req.cookies.get(REFRESH_COOKIE)?.value;
    if (refresh) {
      await backendJson("/auth/logout/", {
        method: "POST",
        body: JSON.stringify({ refresh }),
      }).catch(() => undefined);
    }
    const response = new NextResponse(null, { status: 204 });
    clearAuthCookies(response);
    return response;
  }
  return NextResponse.json({ detail: "یافت نشد." }, { status: 404 });
}

export async function GET(req: NextRequest, ctx: RouteContext<"/api/auth/[action]">) {
  const { action } = await ctx.params;
  if (action !== "session") return NextResponse.json({ detail: "یافت نشد." }, { status: 404 });

  let access = req.cookies.get(ACCESS_COOKIE)?.value;
  const refresh = req.cookies.get(REFRESH_COOKIE)?.value;
  let rotated: TokenPair | null = null;

  if (isExpiring(access) && refresh) {
    rotated = await refreshTokens(refresh);
    access = rotated?.access;
  }
  if (!access) {
    const response = NextResponse.json({ user: null });
    if (refresh) clearAuthCookies(response);
    return response;
  }

  try {
    const { res, body } = await backendJson("/auth/me/", {
      method: "GET",
      headers: { Authorization: `Bearer ${access}` },
    });
    const response = NextResponse.json({ user: res.ok ? body : null });
    if (!res.ok && res.status === 401) clearAuthCookies(response);
    else if (rotated) setAuthCookies(response, rotated);
    response.headers.set("Cache-Control", "no-store");
    return response;
  } catch {
    return NextResponse.json(BACKEND_UNAVAILABLE, { status: 503 });
  }
}
