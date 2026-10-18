"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";

type SessionStatus = "checking" | "signed-in" | "signed-out" | "error";

export function isSignInRequiredPath(pathname: string) {
  return (
    pathname === "/" ||
    ["/about", "/champions", "/contact", "/results", "/rules", "/schedule", "/squads", "/sports"].some(
      (route) => pathname === route || pathname.startsWith(`${route}/`)
    )
  );
}

export function PublicContentGate({ children }: { children: ReactNode }) {
  const pathname = usePathname() ?? "/";
  const gated = isSignInRequiredPath(pathname);
  const [status, setStatus] = useState<SessionStatus>("checking");
  const [retryCount, setRetryCount] = useState(0);

  useEffect(() => {
    if (!gated) return;

    let cancelled = false;
    setStatus("checking");
    fetch("/api/auth/me", { cache: "no-store" })
      .then(async (response) => {
        if (!response.ok) {
          throw new Error(`Session check failed (${response.status}).`);
        }
        return response.json();
      })
      .then((data: { authenticated?: boolean }) => {
        if (!cancelled) {
          setStatus(data.authenticated === true ? "signed-in" : "signed-out");
        }
      })
      .catch((error: unknown) => {
        console.error("Could not verify the sign-in session:", error);
        if (!cancelled) setStatus("error");
      });

    return () => {
      cancelled = true;
    };
  }, [gated, pathname, retryCount]);

  const showPrompt = gated && status !== "signed-in";

  return (
    <>
      <div
        aria-hidden={showPrompt}
        className={showPrompt ? "pointer-events-none select-none blur-sm" : undefined}
      >
        {children}
      </div>
      {showPrompt && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/35 p-4">
          <section
            aria-labelledby="sign-in-gate-title"
            aria-modal="true"
            className="w-full max-w-md rounded-2xl border border-line bg-white p-7 text-center shadow-2xl sm:p-9"
            role="dialog"
          >
            <h1
              className="font-display text-2xl font-bold text-ink"
              id="sign-in-gate-title"
            >
              {status === "checking"
                ? "Checking your sign-in..."
                : status === "error"
                  ? "Unable to verify your sign-in"
                  : "Sign in or Sign Up to view this content"}
            </h1>
            <p className="mt-3 text-sm leading-relaxed text-muted">
              {status === "error"
                ? "Please try again. Your content will stay hidden until your session can be verified."
                : "Sign in with your account or Create Account to view schedules, squads, results, and society information."}
            </p>
            {status === "error" ? (
              <button
                className="mt-6 inline-flex min-h-11 items-center justify-center rounded-xl bg-primary px-6 py-3 text-sm font-bold text-white transition-colors hover:bg-[#09664E]"
                onClick={() => setRetryCount((count) => count + 1)}
                type="button"
              >
                Try again
              </button>
            ) : status === "signed-out" ? (
              <Link
                className="mt-6 inline-flex min-h-11 items-center justify-center rounded-xl bg-primary px-6 py-3 text-sm font-bold text-white transition-colors hover:bg-[#09664E]"
                href={`/auth/login?from=${encodeURIComponent(pathname)}`}
              >
                Sign in
              </Link>
            ) : null}
          </section>
        </div>
      )}
    </>
  );
}
