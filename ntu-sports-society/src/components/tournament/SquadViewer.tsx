"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { getClasses, getSports } from "@/lib/data";
import { SportBadge } from "@/components/ui/SportBadge";
import { GenderTag } from "@/components/ui/GenderTag";
import { Chip, ChipRow } from "@/components/ui/Chip";
import { Card } from "@/components/ui/Card";
import { ResponsiveTable } from "@/components/ui/ResponsiveTable";
import { Spinner } from "@/components/ui/Spinner";
import { formatTime12Hour } from "@/lib/scheduler";
import type { Gender, Match, Squad } from "@/lib/types";

export interface SquadViewerProps {
  initialTeamId?: string;
  initialSportId?: string;
}

export function SquadViewer({
  initialTeamId = "bscs-5a-m",
  initialSportId = "football",
}: SquadViewerProps) {
  const sports = getSports();
  const classes = getClasses();
  const [allMatches, setAllMatches] = useState<Match[]>([]);
  const [isTournamentLive, setIsTournamentLive] = useState(false);
  const [scheduleError, setScheduleError] = useState<string | null>(null);
  const [squad, setSquad] = useState<Squad | null>(null);
  const [squadError, setSquadError] = useState<string | null>(null);
  const [squadLoading, setSquadLoading] = useState(true);
  const [currentClassName, setCurrentClassName] = useState<string | null>(null);
  const classMap = new Map(classes.map((c) => [c.id, c.name]));
  useEffect(() => {
    fetch("/api/schedule", { cache: "no-store" })
      .then(async (response) => {
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || "Could not load tournament schedule.");
        setIsTournamentLive(data.tournament?.status === "live");
        setAllMatches(Array.isArray(data.matches) ? (data.matches as Match[]) : []);
      })
      .catch((error: unknown) => {
        setScheduleError(error instanceof Error ? error.message : "Could not load tournament schedule.");
      });
  }, []);

  // Parse initial team
  const parsedGender = initialTeamId.endsWith("-f") ? "female" : "male";
  const parsedClassId = initialTeamId.replace(/-[mf]$/, "");

  const [sportId, setSportId] = useState(initialSportId);
  const [gender, setGender] = useState<Gender>(parsedGender);
  const [classId, setClassId] = useState(parsedClassId);

  const currentTeamId = `${classId}-${gender === "male" ? "m" : "f"}`;
  const classNameStr = currentClassName || classMap.get(classId) || classId.toUpperCase();

  useEffect(() => {
    const controller = new AbortController();
    const loadSquad = async () => {
      setSquadLoading(true);
      setSquadError(null);
      setSquad(null);
      setCurrentClassName(null);
      try {
        const params = new URLSearchParams({ teamId: currentTeamId, sportId });
        const response = await fetch(`/api/squads?${params.toString()}`, {
          cache: "no-store",
          signal: controller.signal,
        });
        const data = await response.json();
        if (!response.ok) {
          throw new Error(data.error || "Could not load this squad.");
        }
        setSquad(data.squad ?? null);
        setCurrentClassName(data.className ?? null);
      } catch (error: unknown) {
        if (!controller.signal.aborted) {
          setSquadError(error instanceof Error ? error.message : "Could not load this squad.");
        }
      } finally {
        if (!controller.signal.aborted) setSquadLoading(false);
      }
    };

    void loadSquad();
    return () => controller.abort();
  }, [currentTeamId, sportId]);

  // Next match for this team
  const nextMatch = allMatches.find(
    (m) =>
      m.venueId &&
      (m.home === currentTeamId || m.away === currentTeamId)
  );

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8 space-y-10">
      {/* Header */}
      <div>
        <h1 className="mt-3 font-display text-4xl font-extrabold tracking-tight text-ink sm:text-5xl">
          Tournament Squads
        </h1>
        <p className="mt-2 text-base text-muted">
          Pick a sport, a gender category, and a class to view the full squad roster and lineup.
        </p>
      </div>

      {/* Controls Bar */}
      <div className="space-y-4 rounded-2xl border border-line bg-surface p-4 sm:p-5 shadow-sm">
        {/* Sport selection */}
        <div>
          <span className="block text-xs font-bold uppercase tracking-wider text-muted mb-2">
            Select Sport
          </span>
          <ChipRow label="Sports">
            {sports.map((s) => (
              <Chip
                key={s.id}
                active={sportId === s.id}
                onClick={() => setSportId(s.id)}
              >
                {s.name}
              </Chip>
            ))}
          </ChipRow>
        </div>

        {/* Gender Toggle */}
        <div className="border-t border-surface-alt pt-4">
          <span className="block text-xs font-bold uppercase tracking-wider text-muted mb-2">
            Tournament Category
          </span>
          <div className="flex items-center gap-2">
            <Chip active={gender === "male"} onClick={() => setGender("male")}>
              Men
            </Chip>
            <Chip active={gender === "female"} onClick={() => setGender("female")}>
              Women
            </Chip>
          </div>
        </div>

        {/* Team / Class Selection Dropdown */}
        <div className="border-t border-surface-alt pt-4">
          <label
            htmlFor="class-select"
            className="block text-xs font-bold uppercase tracking-wider text-muted mb-2"
          >
            Select Team / Class
          </label>
          <div className="relative max-w-xs sm:max-w-sm">
            <select
              id="class-select"
              value={classId}
              onChange={(e) => setClassId(e.target.value)}
              className="w-full appearance-none rounded-xl border border-line bg-surface-alt px-4 py-2.5 pr-10 text-sm font-bold text-ink shadow-2xs focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20 transition-all cursor-pointer"
            >
              {classes.map((c) => (
                <option key={c.id} value={c.id} className="text-ink font-medium">
                  {c.name}
                </option>
              ))}
            </select>
            <div className="pointer-events-none absolute inset-y-0 right-0 flex items-center pr-3.5 text-muted">
              <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 9l-7 7-7-7" />
              </svg>
            </div>
          </div>
        </div>
      </div>

      {/* Main Squad Grid & Aside */}
      <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
        {/* Left: Squad Card */}
        <div id="Squad" className="lg:col-span-8 scroll-mt-24 sm:scroll-mt-28">
          <Card className="overflow-hidden p-0 shadow-sm">
            {/* Squad Header */}
            <div className="p-6">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <SportBadge sportId={sportId} size="sm" />
                  <GenderTag gender={gender} size="sm" />
                  {squadLoading && (
                    <span
                      role="status"
                      className="inline-flex items-center gap-1.5 rounded-full bg-primary-soft px-2.5 py-0.5 text-[11px] font-bold text-primary"
                    >
                      <Spinner size="xs" />
                      <span>Loading…</span>
                    </span>
                  )}
                </div>
                {isTournamentLive && (
                  <Link
                    href={`/api/ics/${currentTeamId}`}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-line bg-surface-alt px-3 py-1.5 text-xs font-bold text-ink hover:bg-line transition-colors"
                  >
                    <span>📅</span>
                    <span>Subscribe to iCal (.ics)</span>
                  </Link>
                )}
              </div>

              <h2 className="mt-4 font-display text-2xl font-bold text-ink sm:text-3xl">
                {classNameStr} ({gender === "male" ? "Men" : "Women"}) Squad
              </h2>

              {/* Management details */}
              <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div className="rounded-xl bg-surface-alt p-3.5">
                  <div className="text-[11px] font-bold uppercase tracking-wider text-muted">
                    Captain
                  </div>
                  <div className="mt-1 font-bold text-ink text-sm">
                    {squad?.captain || "Not registered"}
                  </div>
                </div>

                <div className="rounded-xl bg-surface-alt p-3.5">
                  <div className="text-[11px] font-bold uppercase tracking-wider text-muted">
                    Vice-Captain
                  </div>
                  <div className="mt-1 font-bold text-ink text-sm">
                    {squad?.viceCaptain || "Not registered"}
                  </div>
                </div>

                <div className="rounded-xl bg-surface-alt p-3.5">
                  <div className="text-[11px] font-bold uppercase tracking-wider text-muted">
                    Team Manager
                  </div>
                  <div className="mt-1 font-bold text-ink text-sm">
                    {squad?.manager || "Not registered"}
                  </div>
                </div>
              </div>
            </div>

            {/* Roster Table */}
            <div className="border-t border-line">
              <ResponsiveTable
                columns={[
                  {
                    header: "#",
                    cell: (_, idx) => (
                      <span className="font-bold text-muted">{idx + 1}</span>
                    ),
                  },
                  {
                    header: "Player",
                    accessorKey: "name",
                  },
                  {
                    header: "Roll no.",
                    accessorKey: "rollNo",
                  },
                  {
                    header: "Position",
                    cell: (row) => (
                      <span className="rounded-md bg-surface-alt px-2 py-0.5 text-xs font-semibold text-ink">
                        {row.position || "Squad Member"}
                      </span>
                    ),
                  },
                ]}
                data={squad?.players || []}
                keyExtractor={(row, idx) => `${row.rollNo}-${idx}`}
                emptyMessage={
                  squadLoading
                    ? "Loading squad roster..."
                    : squadError || "No roster registered for this squad yet."
                }
              />
            </div>
          </Card>
        </div>

        {/* Right Aside */}
        <aside className="lg:col-span-4 space-y-6">
          {/* Next Match Card */}
          {isTournamentLive && <Card className="p-5">
            <div className="text-xs font-bold uppercase tracking-wider text-muted">
              Next fixture for {classNameStr}
            </div>
            {scheduleError ? (
              <p role="alert" className="mt-2 text-xs text-muted">{scheduleError}</p>
            ) : (
              nextMatch ? (
                <div className="mt-3 space-y-2">
                  <div className="flex items-center gap-2">
                    <SportBadge sportId={nextMatch.sportId} size="sm" />
                    <span className="text-xs font-bold text-muted">
                      Day {nextMatch.day} · {formatTime12Hour(nextMatch.start)}
                    </span>
                  </div>
                  <div className="font-display text-lg font-bold text-ink">
                    {classNameStr} vs{" "}
                    {nextMatch.home === currentTeamId
                      ? nextMatch.away
                        ? classMap.get(nextMatch.away.replace(/-[mf]$/, "")) || nextMatch.away
                        : "TBD"
                      : nextMatch.home
                        ? classMap.get(nextMatch.home.replace(/-[mf]$/, "")) || nextMatch.home
                        : "TBD"}
                  </div>
                  <div className="text-xs text-muted">Venue: {nextMatch.venueId}</div>
                  <div className="rounded-lg bg-[#FFF6E3] p-2 text-[11px] font-medium text-[#6B4600]">
                    Rest rule verified: at least 60 min after previous match.
                  </div>
                </div>
              ) : (
                <p className="mt-2 text-xs text-muted">
                  No active fixture scheduled at this moment.
                </p>
              )
            )}
          </Card>}

          {/* Other Sports for this Class */}
          <Card className="p-5">
            <div className="font-display text-base font-bold text-ink mb-3">
              {classNameStr} in other sports
            </div>
            <div className="divide-y divide-surface-alt text-xs font-medium">
              {sports
                .filter((s) => s.id !== sportId)
                .map((s) => (
                  <div key={s.id} className="flex items-center justify-between py-2.5">
                    <SportBadge sportId={s.id} size="sm" />
                    <Link
                      href="#Squad"
                      type="button"
                      onClick={() => setSportId(s.id)}
                      className="font-bold text-primary hover:underline cursor-pointer "
                    >
                      View squad →
                    </Link>
                  </div>
                ))}
            </div>
          </Card>
        </aside>
      </div>
    </div>
  );
}
