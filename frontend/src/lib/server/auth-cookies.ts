import "server-only";

import { decodeJwt } from "jose";
import type { NextResponse } from "next/server";

/** Server-only helpers for the httpOnly JWT cookies used by the BFF layer. */

export const ACCESS_COOKIE = "sa_access";
export const REFRESH_COOKIE = "sa_refresh";

export const BACKEND_URL = (process.env.BACKEND_INTERNAL_URL || "http://localhost:8000").replace(
  /\/$/,
  "",
);

const secure = process.env.NODE_ENV === "production" && process.env.COOKIE_INSECURE !== "true";

export interface TokenPair {
  access: string;
  refresh?: string;
}

function secondsUntilExpiry(token: string): number {
  try {
    const { exp } = decodeJwt(token);
    return exp ? Math.max(0, exp - Math.floor(Date.now() / 1000)) : 0;
  } catch {
    return 0;
  }
}

/** True when the token is missing, unreadable or expires within `skewSeconds`. */
export function isExpiring(token: string | undefined, skewSeconds = 30): boolean {
  return !token || secondsUntilExpiry(token) <= skewSeconds;
}

export function setAuthCookies(res: NextResponse, tokens: TokenPair): void {
  res.cookies.set(ACCESS_COOKIE, tokens.access, {
    httpOnly: true,
    secure,
    sameSite: "lax",
    path: "/",
    maxAge: secondsUntilExpiry(tokens.access),
  });
  if (tokens.refresh) {
    res.cookies.set(REFRESH_COOKIE, tokens.refresh, {
      httpOnly: true,
      secure,
      sameSite: "lax",
      path: "/",
      maxAge: secondsUntilExpiry(tokens.refresh),
    });
  }
}

export function clearAuthCookies(res: NextResponse): void {
  res.cookies.delete(ACCESS_COOKIE);
  res.cookies.delete(REFRESH_COOKIE);
}

/** Exchange a refresh token for a new pair. Returns null when it's no longer valid. */
export async function refreshTokens(refresh: string): Promise<TokenPair | null> {
  try {
    const res = await fetch(`${BACKEND_URL}/api/v1/auth/refresh/`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify({ refresh }),
      cache: "no-store",
    });
    if (!res.ok) return null;
    return (await res.json()) as TokenPair;
  } catch {
    return null;
  }
}

export const BACKEND_UNAVAILABLE = {
  detail: "سرور در دسترس نیست. لطفاً چند لحظه بعد دوباره تلاش کنید.",
  code: "backend_unavailable",
};
