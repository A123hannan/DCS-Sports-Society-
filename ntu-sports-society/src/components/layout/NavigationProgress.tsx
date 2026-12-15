"use client";

import React, {
  createContext,
  Suspense,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";
import { usePathname, useSearchParams } from "next/navigation";
import { Spinner } from "@/components/ui/Spinner";

interface NavigationContextValue {
  isNavigating: boolean;
  pendingPath: string | null;
  startNavigation: (targetPath?: string) => void;
}

const NavigationContext = createContext<NavigationContextValue>({
  isNavigating: false,
  pendingPath: null,
  startNavigation: () => {},
});

export function useNavigationStatus() {
  return useContext(NavigationContext);
}

export function notifyNavigationStart(targetPath?: string) {
  if (typeof window !== "undefined") {
    window.dispatchEvent(
      new CustomEvent("app:navigation-start", { detail: { targetPath } })
    );
  }
}

function NavigationWatcher({ onRouteSettled }: { onRouteSettled: () => void }) {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const searchKey = searchParams?.toString() ?? "";

  useEffect(() => {
    onRouteSettled();
  }, [pathname, searchKey, onRouteSettled]);

  return null;
}

export function NavigationProgressProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const [isNavigating, setIsNavigating] = useState(false);
  const [pendingPath, setPendingPath] = useState<string | null>(null);
  const [progress, setProgress] = useState(0);
  const [showSlowBadge, setShowSlowBadge] = useState(false);

  const incrementTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const slowTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const safetyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const fadeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const clearTimers = useCallback(() => {
    if (incrementTimerRef.current) {
      clearInterval(incrementTimerRef.current);
      incrementTimerRef.current = null;
    }
    if (slowTimerRef.current) {
      clearTimeout(slowTimerRef.current);
      slowTimerRef.current = null;
    }
    if (safetyTimerRef.current) {
      clearTimeout(safetyTimerRef.current);
      safetyTimerRef.current = null;
    }
    if (fadeTimerRef.current) {
      clearTimeout(fadeTimerRef.current);
      fadeTimerRef.current = null;
    }
  }, []);

  const finishNavigation = useCallback(() => {
    clearTimers();
    setPendingPath(null);
    setShowSlowBadge(false);
    setIsNavigating((prev) => {
      if (!prev) return false;
      setProgress(100);
      fadeTimerRef.current = setTimeout(() => {
        setIsNavigating(false);
        setProgress(0);
      }, 180);
      return prev;
    });
  }, [clearTimers]);

  const startNavigation = useCallback(
    (targetPath?: string) => {
      clearTimers();
      setIsNavigating(true);
      setPendingPath(targetPath ?? null);
      setShowSlowBadge(false);
      setProgress(18);

      incrementTimerRef.current = setInterval(() => {
        setProgress((prev) => {
          if (prev >= 88) return prev;
          const step = prev < 50 ? 9 : prev < 75 ? 4 : 1.5;
          return Math.min(88, prev + step);
        });
      }, 180);

      slowTimerRef.current = setTimeout(() => {
        setShowSlowBadge(true);
      }, 220);

      safetyTimerRef.current = setTimeout(() => {
        finishNavigation();
      }, 15000);
    },
    [clearTimers, finishNavigation]
  );

  useEffect(() => {
    const handleDocumentClick = (event: MouseEvent) => {
      if (
        event.defaultPrevented ||
        event.button !== 0 ||
        event.metaKey ||
        event.ctrlKey ||
        event.shiftKey ||
        event.altKey
      ) {
        return;
      }

      const target = event.target as HTMLElement | null;
      const anchor = target?.closest("a[href]") as HTMLAnchorElement | null;
      if (!anchor) return;

      if (
        anchor.target === "_blank" ||
        anchor.hasAttribute("download") ||
        anchor.getAttribute("rel")?.includes("external")
      ) {
        return;
      }

      const rawHref = anchor.getAttribute("href") ?? "";
      if (
        !rawHref ||
        rawHref.startsWith("#") ||
        rawHref.startsWith("mailto:") ||
        rawHref.startsWith("tel:") ||
        rawHref.startsWith("javascript:")
      ) {
        return;
      }

      try {
        const nextUrl = new URL(anchor.href, window.location.href);
        if (nextUrl.origin !== window.location.origin) return;
        const currentUrl = new URL(window.location.href);
        if (
          nextUrl.pathname === currentUrl.pathname &&
          nextUrl.search === currentUrl.search
        ) {
          return;
        }
        startNavigation(nextUrl.pathname);
      } catch {
        // Ignore invalid URLs
      }
    };

    const handleCustomStart = (event: Event) => {
      const detail = (event as CustomEvent<{ targetPath?: string }>).detail;
      startNavigation(detail?.targetPath);
    };

    const handlePopState = () => {
      startNavigation(window.location.pathname);
    };

    document.addEventListener("click", handleDocumentClick);
    window.addEventListener("app:navigation-start", handleCustomStart);
    window.addEventListener("popstate", handlePopState);

    return () => {
      document.removeEventListener("click", handleDocumentClick);
      window.removeEventListener("app:navigation-start", handleCustomStart);
      window.removeEventListener("popstate", handlePopState);
      clearTimers();
    };
  }, [clearTimers, startNavigation]);

  return (
    <NavigationContext.Provider
      value={{ isNavigating, pendingPath, startNavigation }}
    >
      <Suspense fallback={null}>
        <NavigationWatcher onRouteSettled={finishNavigation} />
      </Suspense>

      {isNavigating && (
        <div
          aria-hidden="true"
          className="pointer-events-none fixed inset-x-0 top-0 z-[9999]"
        >
          <div
            className="h-[3px] bg-gradient-to-r from-primary via-accent to-primary shadow-[0_0_10px_rgba(26,111,191,0.55)] transition-all duration-200 ease-out"
            style={{ width: `${progress}%` }}
          />
          {showSlowBadge && (
            <div className="fixed right-4 top-16 z-[9999] flex items-center gap-2 rounded-full border border-primary/20 bg-white/95 px-3.5 py-1.5 text-xs font-bold text-primary shadow-lg backdrop-blur-sm">
              <Spinner size="xs" />
              <span>Opening page…</span>
            </div>
          )}
        </div>
      )}

      {children}
    </NavigationContext.Provider>
  );
}
