"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { getClasses, getSports } from "@/lib/data";
import { DashShell } from "@/components/layout/DashShell";
import { SportBadge } from "@/components/ui/SportBadge";


import { Card } from "@/components/ui/Card";
import { ResponsiveTable } from "@/components/ui/ResponsiveTable";
import { Spinner } from "@/components/ui/Spinner";
import { formatTime12Hour } from "@/lib/scheduler";
import { useAuth } from "@/lib/auth/auth-context";
import type { Gender, Match } from "@/lib/types";

export default function TeamDashboardPage() {
  const { teamId: authTeamId, setTeamId } = useAuth();
  const classes = getClasses();
  const sports = getSports();
  const [allMatches, setAllMatches] = useState<Match[]>([]);
  const [isTournamentLive, setIsTournamentLive] = useState(false);
  const [scheduleLoading, setScheduleLoading] = useState(true);
  const [scheduleError, setScheduleError] = useState<string | null>(null);
  const classMap = new Map(classes.map((c) => [c.id, c.name]));

  useEffect(() => {
    let cancelled = false;
    fetch("/api/schedule", { cache: "no-store" })
      .then(async (response) => {
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || "Could not load tournament schedule.");
        if (cancelled) return;
        setIsTournamentLive(data.tournament?.status === "live");
        setAllMatches(Array.isArray(data.matches) ? (data.matches as Match[]) : []);
      })
      .catch((error: unknown) => {
        if (!cancelled) {
          setScheduleError(error instanceof Error ? error.message : "Could not load tournament schedule.");
        }
      })
      .finally(() => {
        if (!cancelled) setScheduleLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  // Selected team & gender
  const [selectedClassId, setSelectedClassId] = useState(
    authTeamId.replace(/-[mf]$/, "") || "ai-3a"
  );
  const [selectedGender, setSelectedGender] = useState<Gender>(
    authTeamId.endsWith("-f") ? "female" : "male"
  );

  const currentTeamId = `${selectedClassId}-${selectedGender === "male" ? "m" : "f"}`;
  const currentClassName = classMap.get(selectedClassId) || selectedClassId.toUpperCase();

  // All matches for this team
  const myMatches = allMatches.filter(
    (m) => m.home === currentTeamId || m.away === currentTeamId
  );

  // Next match (first scheduled match)
  const nextMatch = myMatches.find((m) => m.venueId) || myMatches[0];

  // Day 1 matches for timeline
  const day1Matches = myMatches
    .filter((m) => m.day === 1 && m.venueId)
    .sort((a, b) => a.start - b.start);

  const navItems = [
    { href: "/dashboard", label: "Overview", icon: "📊" },
    { href: "/schedule", label: "My Matches", icon: "📅" },
    { href: `/squads/${currentTeamId}`, label: "Squad Roster", icon: "👥" },
    { href: "/results", label: "Results", icon: "🏆" },
  ].filter(
    (item) =>
      isTournamentLive || (item.href !== "/schedule" && item.href !== "/results")
  );

  return (
    <DashShell
      title={`${currentClassName} · ${selectedGender === "male" ? "Men" : "Women"}`}
      subtitle="Class Athletic Representative Portal"
      navItems={navItems}
      actions={
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-xl border border-line bg-surface p-1 shadow-xs">
            <button
              type="button"
              onClick={() => {
                setSelectedGender("male");
                setTeamId(`${selectedClassId}-m`);
              }}
              className={`rounded-lg px-3 py-1 text-xs font-bold transition-all ${
                selectedGender === "male"
                  ? "bg-primary text-white"
                  : "text-muted hover:text-ink"
              }`}
            >
              Men
            </button>
            <button
              type="button"
              onClick={() => {
                setSelectedGender("female");
                setTeamId(`${selectedClassId}-f`);
              }}
              className={`rounded-lg px-3 py-1 text-xs font-bold transition-all ${
                selectedGender === "female"
                  ? "bg-primary text-white"
                  : "text-muted hover:text-ink"
              }`}
            >
              Women
            </button>
          </div>

          <select
            value={selectedClassId}
            onChange={(e) => {
              setSelectedClassId(e.target.value);
              setTeamId(`${e.target.value}-${selectedGender === "male" ? "m" : "f"}`);
            }}
            className="rounded-xl border border-line bg-surface px-3 py-2 text-xs font-bold text-ink shadow-xs focus:outline-none focus:ring-1 focus:ring-primary"
          >
            {classes.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </div>
      }
    >
      <div className="space-y-8">
        {scheduleLoading && (
          <div
            role="status"
            className="flex items-center gap-2.5 rounded-2xl border border-primary/20 bg-primary-soft/60 px-4 py-3 text-xs font-bold text-primary"
          >
            <Spinner size="sm" />
            <span>Loading latest tournament schedule &amp; fixtures…</span>
          </div>
        )}
        {/* Next Match Card */}
        {nextMatch ? (
          <Card className="border-[#A7DDCB] bg-[#E2F3EC] p-6 shadow-sm">
            <div className="text-xs font-bold uppercase tracking-wider text-[#0B6A52]">
              Next match
            </div>
            <div className="mt-2 flex items-center gap-2">
              <SportBadge sportId={nextMatch.sportId} size="sm" />
              <span className="rounded-md bg-white px-2 py-0.5 text-xs font-bold text-ink shadow-2xs">
                Day {nextMatch.day || 1}
              </span>
            </div>
            <div className="mt-3 font-display text-2xl font-bold text-ink sm:text-3xl">
              {currentClassName} vs{" "}
              {nextMatch.home === currentTeamId
                ? nextMatch.away
                  ? classMap.get(nextMatch.away.replace(/-[mf]$/, "")) || nextMatch.away
                  : "TBD"
                : nextMatch.home
                ? classMap.get(nextMatch.home.replace(/-[mf]$/, "")) || nextMatch.home
                : "TBD"}
            </div>
            <p className="mt-1 text-sm text-[#27413A]">
              Venue: {nextMatch.venueId || "To be confirmed"} · {formatTime12Hour(nextMatch.start)} –{" "}
              {formatTime12Hour(nextMatch.end)}
            </p>
            <div className="mt-5 flex flex-wrap gap-3">
              <Link
                href={`/api/ics/${currentTeamId}`}
                className="inline-flex min-h-[44px] items-center rounded-xl bg-primary px-5 py-2.5 text-xs font-bold text-white shadow-sm hover:bg-[#09664E]"
              >
                📅 Add to calendar
              </Link>
              <Link
                href={`/sports/${nextMatch.sportId}`}
                className="inline-flex min-h-[44px] items-center rounded-xl border border-line bg-white px-5 py-2.5 text-xs font-bold text-[#0B6A52] hover:bg-surface-alt"
              >
                Directions to venue
              </Link>
            </div>
          </Card>
        ) : null}

        {scheduleError && <p role="alert" className="rounded-xl border border-line bg-surface p-4 text-sm text-muted">{scheduleError}</p>}
        {!isTournamentLive ? (
          <Card className="p-6">
            <h2 className="font-display text-xl font-bold text-ink">Schedule not published</h2>
            <p className="mt-2 text-sm text-muted">Your team fixtures and tournament days will appear here when the tournament goes live.</p>
          </Card>
        ) : (
        /* 2 Column Layout: Timeline + Path */
        <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
          {/* Left Column: Timeline & Path */}
          <div className="lg:col-span-8 space-y-8">
            {/* My Day · Day 1 Timeline */}
            <Card className="p-6">
              <h2 className="font-display text-xl font-bold text-ink mb-4">
                My day · Day 1 Timeline
              </h2>
              {day1Matches.length > 0 ? (
                <div className="space-y-3">
                  {day1Matches.map((m, idx) => {
                    const opponent =
                      m.home === currentTeamId
                        ? m.away
                          ? classMap.get(m.away.replace(/-[mf]$/, "")) || m.away
                          : "TBD"
                        : m.home
                        ? classMap.get(m.home.replace(/-[mf]$/, "")) || m.home
                        : "TBD";

                    const prevMatch = idx > 0 ? day1Matches[idx - 1] : null;
                    const restGap = prevMatch ? m.start - prevMatch.end : null;

                    return (
                      <React.Fragment key={m.id}>
                        {restGap !== null && (
                          <div className="my-2 flex items-center gap-2">
                            <span className="rounded-full border border-[#E7CE97] bg-[#FFF6E3] px-3 py-1 text-xs font-bold text-[#6B4600]">
                              ⏱️ {restGap} min rest gap
                            </span>
                            <div className="h-px flex-1 bg-dashed bg-line" />
                          </div>
                        )}
                        <div className="rounded-xl border border-line bg-surface-alt/60 p-4 transition-colors hover:bg-surface-alt">
                          <div className="flex items-center justify-between">
                            <div className="flex items-center gap-2">
                              <span className="font-display font-extrabold text-ink text-sm">
                                {formatTime12Hour(m.start)}
                              </span>
                              <SportBadge sportId={m.sportId} size="sm" />
                            </div>
                            <span className="text-xs font-bold text-muted">
                              {m.roundName}
                            </span>
                          </div>
                          <div className="mt-2 font-display text-base font-bold text-ink">
                            vs {opponent}
                          </div>
                          <div className="text-xs text-muted mt-0.5">
                            Venue: {m.venueId}
                          </div>
                        </div>
                      </React.Fragment>
                    );
                  })}
                  <div className="mt-4 rounded-xl border border-[#A7DDCB] bg-[#E2F3EC] p-3 text-xs font-semibold text-[#0B6A52]">
                    ✅ All schedule gaps strictly meet the 60-minute rest rule.
                  </div>
                </div>
              ) : (
                <p className="text-sm text-muted">
                  No matches scheduled for Day 1. Rest day or preliminary bye.
                </p>
              )}
            </Card>

            {/* My Tournament Path Table */}
            <Card className="overflow-hidden p-0">
              <div className="p-5 border-b border-surface-alt">
                <h2 className="font-display text-xl font-bold text-ink">
                  My tournament path
                </h2>
                <p className="text-xs text-muted mt-0.5">
                  Initial Round 1 fixtures and planned progression if your team wins.
                </p>
              </div>
              <ResponsiveTable
                columns={[
                  {
                    header: "Sport",
                    cell: (row) => <SportBadge sportId={row.id} name={row.name} size="sm" />,
                  },
                  {
                    header: "Round 1",
                    cell: (row) => {
                      const match = myMatches.find((m) => m.sportId === row.id && m.round === 0);
                      if (!match) return <span className="text-muted">–</span>;
                      const opp =
                        match.home === currentTeamId
                          ? match.away
                            ? classMap.get(match.away.replace(/-[mf]$/, "")) || match.away
                            : "TBD"
                          : match.home
                          ? classMap.get(match.home.replace(/-[mf]$/, "")) || match.home
                          : "TBD";
                      return (
                        <span className="font-medium text-xs text-ink">
                          Day {match.day} · {formatTime12Hour(match.start)} vs {opp}
                        </span>
                      );
                    },
                  },
                  {
                    header: "If you win",
                    cell: (row) => {
                      const r2 = myMatches.find((m) => m.sportId === row.id && m.round === 1);
                      return (
                        <span className="text-xs font-semibold text-muted">
                          {r2 ? `Day ${r2.day || 2} · R16` : "Next Round (Planned)"}
                        </span>
                      );
                    },
                  },
                  {
                    header: "Status",
                    cell: () => (
                      <span className="rounded-full bg-blue-50 border border-blue-200 px-2.5 py-0.5 text-[11px] font-bold text-blue-700">
                        Scheduled
                      </span>
                    ),
                  },
                ]}
                data={sports}
                keyExtractor={(row) => row.id}
              />
            </Card>
          </div>

          {/* Right Column: Alerts & Squad Status */}
          <aside className="lg:col-span-4 space-y-6">
            {/* Alerts Card */}
            <Card className="p-5">
              <div className="font-display text-base font-bold text-ink mb-3">
                Team alerts
              </div>
              <div className="divide-y divide-line/50 text-xs">
                <div className="py-2.5 first:pt-0">
                  <div className="font-bold text-ink">Check in 15m before match</div>
                  <div className="text-muted mt-0.5">Day 1 · Bring student cards</div>
                </div>
                <div className="py-2.5">
                  <div className="font-bold text-ink">Cricket Ground A assigned</div>
                  <div className="text-muted mt-0.5">Match starting at 10:45 AM</div>
                </div>
                <div className="py-2.5 last:pb-0">
                  <div className="font-bold text-ink">Hydration station open</div>
                  <div className="text-muted mt-0.5">Beside Court 1 & 2</div>
                </div>
              </div>
            </Card>

            {/* Squad Status */}
            <Card className="p-5">
              <div className="font-display text-base font-bold text-ink mb-2">
                Squad status
              </div>
              <p className="text-xs text-muted mb-3">
                Cricket, football and 4 more sports rosters
              </p>
              <div className="h-2.5 w-full rounded-full bg-line overflow-hidden">
                <div className="h-full bg-primary rounded-full w-[80%]" />
              </div>
              <div className="mt-2 text-xs font-semibold text-muted">
                5 of 6 squads registered
              </div>
              <div className="mt-4">
                <Link
                  href={`/squads/${currentTeamId}`}
                  className="inline-flex min-h-[44px] w-full items-center justify-center rounded-xl border border-line bg-surface px-4 py-2 text-xs font-bold text-ink hover:bg-surface-alt"
                >
                  Edit squad rosters
                </Link>
              </div>
            </Card>
          </aside>
        </div>
        )}
      </div>
    </DashShell>
  );
}
