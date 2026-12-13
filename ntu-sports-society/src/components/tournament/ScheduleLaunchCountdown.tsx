"use client";

import React, {
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";
import { useRouter } from "next/navigation";

interface ScheduleLaunchCountdownProps {
  targetAt: string;
}

const DAY_MS = 24 * 60 * 60 * 1000;

export function ScheduleLaunchCountdown({
  targetAt,
}: ScheduleLaunchCountdownProps) {
  const router = useRouter();
  const [now, setNow] = useState<number | null>(null);
  const [isLaunching, setIsLaunching] = useState(false);
  const [launchError, setLaunchError] = useState<string | null>(null);
  const launchAttempted = useRef(false);
  const targetTime = new Date(targetAt).getTime();

  useEffect(() => {
    setNow(Date.now());
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  const remaining = now === null || !Number.isFinite(targetTime)
    ? null
    : targetTime - now;
  const launchTimePassed = remaining !== null && remaining <= 0;
  const urgent = remaining !== null && remaining > 0 && remaining <= DAY_MS;

  const launchSchedule = useCallback(async () => {
    if (launchAttempted.current) return;
    launchAttempted.current = true;
    setIsLaunching(true);
    setLaunchError(null);
    try {
      const response = await fetch("/api/schedule/launch", { method: "POST" });
      const data: {
        ok?: boolean;
        status?: string;
        error?: string;
      } = await response.json();
      if (!response.ok || !data.ok) {
        throw new Error(data.error || "Could not publish the schedule.");
      }
      if (data.status !== "live") {
        throw new Error("The scheduled launch time has not arrived yet.");
      }
      window.dispatchEvent(new Event("tournament-status-changed"));
      router.refresh();
    } catch (error) {
      setLaunchError(
        error instanceof Error
          ? error.message
          : "Could not publish the schedule."
      );
    } finally {
      setIsLaunching(false);
    }
  }, [router]);

  useEffect(() => {
    if (launchTimePassed) {
      void launchSchedule();
    }
  }, [launchTimePassed, launchSchedule]);

  if (!Number.isFinite(targetTime)) return null;

  const totalSeconds = remaining === null
    ? null
    : Math.max(0, Math.floor(remaining / 1000));
  const days = totalSeconds === null ? "--" : String(Math.floor(totalSeconds / 86_400));
  const hours = totalSeconds === null ? "--" : String(Math.floor((totalSeconds % 86_400) / 3_600)).padStart(2, "0");
  const minutes = totalSeconds === null ? "--" : String(Math.floor((totalSeconds % 3_600) / 60)).padStart(2, "0");
  const seconds = totalSeconds === null ? "--" : String(totalSeconds % 60).padStart(2, "0");

  return (
    <section
      aria-label="Schedule launch countdown"
      className={`h-full rounded-2xl border p-4 sm:p-5 ${
        urgent
          ? "border-amber-400 bg-amber-50"
          : "border-primary/20 bg-primary-soft/70"
      }`}
    >
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className={`text-sm font-extrabold ${urgent ? "text-amber-950" : "text-ink"}`}>
            {launchError
              ? "Schedule launch needs attention"
              : isLaunching
                ? "Publishing the schedule..."
                : launchTimePassed
                  ? "Scheduled launch time reached"
                  : urgent
                    ? "The schedule is launching soon!"
                    : "Countdown to schedule launch"}
          </p>
          <p
            className={`mt-1 text-xs ${launchError ? "text-red-700" : urgent ? "text-amber-900" : "text-muted"}`}
            role={launchError ? "alert" : undefined}
          >
            {launchError ||
              (isLaunching
                ? "The schedule is being published now."
                : launchTimePassed
                  ? "Publishing will start automatically."
                  : "The schedule will be available when the tournament goes live.")}
          </p>
          {launchError && (
            <button
              type="button"
              onClick={() => {
                launchAttempted.current = false;
                void launchSchedule();
              }}
              className="mt-3 inline-flex min-h-9 items-center rounded-lg border border-red-300 bg-white px-3 py-1.5 text-xs font-bold text-red-800 hover:bg-red-50"
            >
              Retry launch
            </button>
          )}
        </div>

        {!launchTimePassed && (
          <div className="flex gap-2" aria-label="Time remaining">
            {[
              { label: "Days", value: days },
              { label: "Hours", value: hours },
              { label: "Minutes", value: minutes },
              { label: "Seconds", value: seconds },
            ].map(({ label, value }) => (
              <div
                key={label}
                className="min-w-12 rounded-lg border border-white/80 bg-white px-2 py-1.5 text-center shadow-sm"
              >
                <span className="block font-mono text-lg font-black leading-5 text-ink">
                  {value}
                </span>
                <span className="mt-1 block text-[9px] font-bold uppercase tracking-wide text-muted">
                  {label}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
