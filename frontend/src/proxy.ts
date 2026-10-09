import { decodeJwt } from "jose";
import { NextResponse, type NextRequest } from "next/server";

/**
 * Route gating for UX only. Real authorization is enforced by the Django API on
 * every request; here we just avoid rendering pages a visitor can't use.
 */

const ACCESS_COOKIE = "sa_access";
const REFRESH_COOKIE = "sa_refresh";

type Role = "user" | "business_owner" | "admin";

const RULES: { prefix: string; roles?: Role[] }[] = [
  { prefix: "/admin", roles: ["admin"] },
  { prefix: "/business/dashboard", roles: ["business_owner", "admin"] },
  { prefix: "/business/places", roles: ["business_owner", "admin"] },
  { prefix: "/chat" },
  { prefix: "/saved" },
  { prefix: "/profile" },
];

const GUEST_ONLY = ["/login", "/register"];

function readRole(req: NextRequest): Role | null {
  // The refresh token outlives the access token, so it is the session indicator.
  const token = req.cookies.get(REFRESH_COOKIE)?.value || req.cookies.get(ACCESS_COOKIE)?.value;
  if (!token) return null;
  try {
    const { exp, role } = decodeJwt(token);
    if (exp && exp * 1000 < Date.now()) return null;
    return (role as Role) ?? "user";
  } catch {
    return null;
  }
}

export function proxy(req: NextRequest) {
  const { pathname, search } = req.nextUrl;
  const role = readRole(req);

  if (role && GUEST_ONLY.some((p) => pathname === p)) {
    const next = req.nextUrl.searchParams.get("next");
    const safeNext = next && next.startsWith("/") && !next.startsWith("//") ? next : "/chat";
    return NextResponse.redirect(new URL(safeNext, req.url));
  }

  const rule = RULES.find((r) => pathname === r.prefix || pathname.startsWith(`${r.prefix}/`));
  if (!rule) return NextResponse.next();

  if (!role) {
    const login = new URL("/login", req.url);
    login.searchParams.set("next", `${pathname}${search}`);
    return NextResponse.redirect(login);
  }
  if (rule.roles && !rule.roles.includes(role)) {
    return NextResponse.redirect(new URL("/", req.url));
  }
  return NextResponse.next();
}

export const config = {
  matcher: [
    "/admin/:path*",
    "/business/dashboard/:path*",
    "/business/places/:path*",
    "/chat/:path*",
    "/saved/:path*",
    "/profile/:path*",
    "/login",
    "/register",
  ],
};
