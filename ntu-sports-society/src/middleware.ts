import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

const SESSION_COOKIE = "ntu_session";

function getSession(req: NextRequest) {
  const raw = req.cookies.get(SESSION_COOKIE)?.value;
  if (!raw) return null;
  try {
    return JSON.parse(Buffer.from(raw, "base64").toString("utf-8")) as {
      role: string;
      email: string;
      name?: string;
      iat: number;
    };
  } catch {
    return null;
  }
}

export function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;

  // 1. Always allow static assets and Next.js internals
  if (
    pathname.startsWith("/_next") ||
    pathname.startsWith("/fonts") ||
    pathname.startsWith("/images") ||
    pathname.startsWith("/Images") ||
    pathname.includes(".")
  ) {
    return NextResponse.next();
  }

  // 2. Allow public content and auth APIs
  if (
    pathname.startsWith("/api/content") ||
    pathname.startsWith("/api/auth") ||
    pathname.startsWith("/api/schedule") ||
    pathname.startsWith("/api/ics")
  ) {
    return NextResponse.next();
  }

  // 3. Allow public GET on match lists so user schedule & live broadcasts update
  if (
    pathname === "/api/admin/matches" &&
    req.method === "GET" &&
    req.nextUrl.searchParams.get("all") !== "true"
  ) {
    return NextResponse.next();
  }

  const session = getSession(req);

  // 3b. Allow authenticated scorers, heads, and admins to fetch complete match schedule
  if (
    pathname === "/api/admin/matches" &&
    req.method === "GET" &&
    session &&
    ["admin", "scorer", "head"].includes(session.role)
  ) {
    return NextResponse.next();
  }

  // 4. Protect /admin and admin mutation APIs
  if (pathname.startsWith("/admin") || pathname.startsWith("/api/admin")) {
    if (!session) {
      if (pathname.startsWith("/api/")) {
        return NextResponse.json({ error: "Admin authentication required" }, { status: 401 });
      }
      const url = req.nextUrl.clone();
      url.pathname = "/auth/login";
      url.searchParams.set("from", pathname);
      return NextResponse.redirect(url);
    }

    // Umpires or non-admins cannot access admin panel
    if (session.role !== "admin") {
      if (pathname.startsWith("/api/")) {
        return NextResponse.json({ error: "Forbidden: Admin privileges required" }, { status: 403 });
      }
      // If umpire/scorer tries to access /admin, redirect them to /scorer
      if (session.role === "scorer") {
        return NextResponse.redirect(new URL("/scorer", req.url));
      }
      return NextResponse.redirect(new URL("/", req.url));
    }

    return NextResponse.next();
  }

  // 5. Protect sports head pages and APIs
  if (pathname.startsWith("/head") || pathname.startsWith("/api/head")) {
    if (!session) {
      if (pathname.startsWith("/api/")) {
        return NextResponse.json({ error: "Sports head authentication required" }, { status: 401 });
      }
      const url = req.nextUrl.clone();
      url.pathname = "/auth/login";
      url.searchParams.set("from", pathname);
      return NextResponse.redirect(url);
    }

    if (session.role !== "head") {
      if (pathname.startsWith("/api/")) {
        return NextResponse.json({ error: "Sports head privileges required" }, { status: 403 });
      }
      return NextResponse.redirect(new URL("/", req.url));
    }
    return NextResponse.next();
  }

  // 6. Protect /scorer and scorer APIs
  if (pathname.startsWith("/scorer") || pathname.startsWith("/api/scorer")) {
    if (!session) {
      if (pathname.startsWith("/api/")) {
        return NextResponse.json({ error: "Scorer authentication required" }, { status: 401 });
      }
      const url = req.nextUrl.clone();
      url.pathname = "/auth/login";
      url.searchParams.set("from", pathname);
      return NextResponse.redirect(url);
    }

    if (!["scorer", "head", "admin"].includes(session.role)) {
      if (pathname.startsWith("/api/")) {
        return NextResponse.json({ error: "Forbidden: Scorer privileges required" }, { status: 403 });
      }
      return NextResponse.redirect(new URL("/", req.url));
    }

    return NextResponse.next();
  }

  // 6. Protect /rep and class rep APIs
  if (pathname.startsWith("/rep") || pathname.startsWith("/api/rep")) {
    if (!session) {
      if (pathname.startsWith("/api/")) {
        return NextResponse.json({ error: "Authentication required" }, { status: 401 });
      }
      const url = req.nextUrl.clone();
      url.pathname = "/auth/login";
      url.searchParams.set("from", pathname);
      return NextResponse.redirect(url);
    }

    if (!["class_rep", "admin"].includes(session.role)) {
      if (pathname.startsWith("/api/")) {
        return NextResponse.json({ error: "Forbidden: Class Rep privileges required" }, { status: 403 });
      }
      return NextResponse.redirect(new URL("/", req.url));
    }

    return NextResponse.next();
  }

  // 7. All other routes are public (Home, Schedule, Results, Rules, About, Contact, Squads, etc.)
  return NextResponse.next();
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
