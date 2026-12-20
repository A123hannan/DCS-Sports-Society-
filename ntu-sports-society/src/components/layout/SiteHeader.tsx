"use client";

import { useState, useEffect, useCallback, useRef } from "react";
import Link from "next/link";
import Image from "next/image";
import { usePathname } from "next/navigation";
import { Spinner } from "@/components/ui/Spinner";
import { useNavigationStatus } from "@/components/layout/NavigationProgress";

function readSessionFromCookie(): {
  email: string;
  role: string;
  name?: string;
} | null {
  try {
    const match = document.cookie
      .split("; ")
      .find((c) => c.startsWith("ntu_session="));
    if (match) {
      const val = decodeURIComponent(match.split("=")[1]);
      return JSON.parse(atob(val));
    }
  } catch {
    // ignore malformed cookie
  }
  return null;
}

export function SiteHeader() {
  const pathname = usePathname();
  const { isNavigating, pendingPath } = useNavigationStatus();

  const navLinks = [
    { href: "/", label: "Home" },
    { href: "/about", label: "About" },
    { href: "/squads", label: "Squads" },
    { href: "/live", label: "Live" },
    { href: "/schedule", label: "Schedule" },
    { href: "/results", label: "Results" },
    { href: "/rules", label: "Rules" },
    { href: "/champions", label: "Champions" },
    { href: "/contact", label: "Contact" },
  ];

  const [session, setSession] = useState<{
    email: string;
    role: string;
    name?: string;
  } | null>(null);
  const [tournamentLive, setTournamentLive] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const lastStatusCheckRef = useRef(0);

  const verifySession = useCallback(() => {
    const cookieSession = readSessionFromCookie();
    setSession(cookieSession);
    if (!cookieSession) return;

    fetch("/api/auth/me")
      .then((r) => r.json())
      .then((res) => {
        if (res.authenticated && res.user) {
          setSession(res.user);
        } else {
          setSession(null);
        }
      })
      .catch(() => {});
  }, []);

  const fetchTournamentStatus = useCallback((force = false) => {
    const now = Date.now();
    if (!force && now - lastStatusCheckRef.current < 30_000) {
      return;
    }
    lastStatusCheckRef.current = now;

    fetch("/api/schedule/status", { cache: "no-store" })
      .then(async (response) => {
        const data = await response.json();
        if (!response.ok) {
          throw new Error(data.error || "Could not load tournament status.");
        }
        setTournamentLive(data.tournament?.status === "live");
      })
      .catch((error: unknown) => {
        setTournamentLive(false);
        console.error(
          "Could not determine whether tournament navigation is available:",
          error
        );
      });
  }, []);

  // Sync cookie synchronously when pathname changes without hammering APIs on every click
  useEffect(() => {
    setSession(readSessionFromCookie());
  }, [pathname]);

  useEffect(() => {
    verifySession();
    fetchTournamentStatus(true);

    const handleTournamentChanged = () => fetchTournamentStatus(true);
    const handleFocus = () => fetchTournamentStatus(false);
    const handleAuthChanged = () => verifySession();

    window.addEventListener("tournament-status-changed", handleTournamentChanged);
    window.addEventListener("focus", handleFocus);
    window.addEventListener("auth-changed", handleAuthChanged);
    return () => {
      window.removeEventListener("tournament-status-changed", handleTournamentChanged);
      window.removeEventListener("focus", handleFocus);
      window.removeEventListener("auth-changed", handleAuthChanged);
    };
  }, [fetchTournamentStatus, verifySession]);

  const handleLogout = async () => {
    if (loggingOut) return;
    setLoggingOut(true);
    try {
      await fetch("/api/auth/logout", { method: "POST" });
    } finally {
      setSession(null);
      window.location.assign("/");
    }
  };

  return (
    <header className="sticky top-0 z-40 border-b border-line bg-white shadow-sm">
      <div className="mx-auto flex max-w-[1500px] flex-wrap items-center justify-between gap-4 px-4 py-3 sm:px-8">
        {/* Brand with Logo */}
        <Link href="/" className="flex items-center gap-3">
          <Image
            src="/Images/DCS Sports society Logo.jpg"
            alt="DCS Sports Society Logo"
            width={44}
            height={44}
            className="rounded-lg"
          />
          <div className="hidden lg:flex flex-col leading-tight">
            <div className="font-display text-[17px] font-bold text-ink">
              DCS Sports Society
            </div>
            <div className="text-[12px] text-muted">
              National Textile University · Faisalabad
            </div>
          </div>
        </Link>

        {/* Navigation */}
        <nav
          aria-label="Main Navigation"
          className="order-3 flex w-full items-center gap-4 sm:gap-6 overflow-x-auto text-[13px] sm:text-[15px] font-medium whitespace-nowrap pb-1.5 pt-0.5 sm:order-2 sm:w-auto sm:pb-0 sm:pt-0 no-scrollbar"
        >
          {navLinks
            .filter(
              (link) =>
                tournamentLive ||
                (link.href !== "/schedule" && link.href !== "/results")
            )
            .map((link) => {
              const isActive =
                link.href === "/"
                  ? pathname === "/"
                  : pathname?.startsWith(link.href);
              const isPending = isNavigating && pendingPath === link.href;
              return (
                <Link
                  key={link.href}
                  href={link.href}
                  className={`inline-flex items-center gap-1.5 py-1 transition-colors shrink-0 ${
                    isActive
                      ? "font-bold text-primary"
                      : isPending
                        ? "font-semibold text-primary"
                        : "text-ink hover:text-primary"
                  }`}
                >
                  <span>{link.label}</span>
                  {isPending && <Spinner size="xs" />}
                </Link>
              );
            })}
        </nav>

        {/* Auth Actions */}
        <div className="order-2 flex items-center gap-2.5 sm:order-3">
          {session ? (
            <>
              {session.role === "admin" && (
                <Link
                  href="/admin"
                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-primary px-4 py-2 text-xs sm:text-sm font-bold text-white transition-opacity hover:opacity-90"
                >
                  {isNavigating && pendingPath === "/admin" && <Spinner size="xs" />}
                  <span>Admin</span>
                </Link>
              )}
              {session.role === "scorer" && (
                <Link
                  href="/scorer"
                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-primary px-4 py-2 text-xs sm:text-sm font-bold text-white transition-opacity hover:opacity-90"
                >
                  {isNavigating && pendingPath === "/scorer" && <Spinner size="xs" />}
                  <span>Scorer</span>
                </Link>
              )}
              {session.role === "head" && (
                <Link
                  href="/scorer"
                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-primary px-4 py-2 text-xs sm:text-sm font-bold text-white transition-opacity hover:opacity-90"
                >
                  {isNavigating && pendingPath === "/scorer" && <Spinner size="xs" />}
                  <span>Official Console</span>
                </Link>
              )}
              {session.role === "class_rep" && (
                <Link
                  href="/rep"
                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-primary px-4 py-2 text-xs sm:text-sm font-bold text-white transition-opacity hover:opacity-90"
                >
                  {isNavigating && pendingPath === "/rep" && <Spinner size="xs" />}
                  <span>Manage Squads</span>
                </Link>
              )}
              <button
                type="button"
                onClick={handleLogout}
                disabled={loggingOut}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-line bg-surface px-4 py-2 text-xs sm:text-sm font-bold text-ink transition-all hover:bg-surface-alt cursor-pointer disabled:opacity-60 disabled:cursor-wait"
              >
                {loggingOut && <Spinner size="xs" />}
                <span>{loggingOut ? "Signing out..." : "Logout"}</span>
              </button>
            </>
          ) : (
            <Link
              href="/auth/login"
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-primary px-4 py-2 text-xs sm:text-sm font-bold text-white transition-opacity hover:opacity-90"
            >
              {isNavigating && pendingPath === "/auth/login" && <Spinner size="xs" />}
              <span>Sign in</span>
            </Link>
          )}
        </div>
      </div>
    </header>
  );
}
