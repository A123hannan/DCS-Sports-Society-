"use client";

import React, { Suspense, useState, useMemo } from "react";
import { useSearchParams, useRouter } from "next/navigation";
import { getClasses, getMatches, getSports } from "@/lib/data";
import { SportBadge } from "@/components/ui/SportBadge";
import { GenderTag } from "@/components/ui/GenderTag";
import { SampleTag } from "@/components/ui/SampleTag";
import { Chip, ChipRow } from "@/components/ui/Chip";
import { Card } from "@/components/ui/Card";
import { ResponsiveTable } from "@/components/ui/ResponsiveTable";
import { hhmm } from "@/lib/scheduler";
import type { Gender, Match } from "@/lib/types";

function ResultsContent() {
  const searchParams = useSearchParams();
  const router = useRouter();

  const sports = getSports();
  const allMatches = getMatches();
  const classes = getClasses();
  const classMap = new Map(classes.map((c) => [c.id, c.name]));

  const initialSport = searchParams.get("sport") || "football";
  const initialGender = (searchParams.get("g") || "male") as Gender;

  const [sportId, setSportId] = useState(initialSport);
  const [gender, setGender] = useState<Gender>(initialGender);

  const updateFilters = (newSport: string, newGender: Gender) => {
    setSportId(newSport);
    setGender(newGender);
    const params = new URLSearchParams();
    params.set("sport", newSport);
    params.set("g", newGender);
    router.replace(`/results?${params.toString()}`, { scroll: false });
  };

  const getTeamName = (teamId: string | null) => {
    if (!teamId) return "TBD";
    const base = teamId.replace(/-[mf]$/, "");
    return classMap.get(base) || base.toUpperCase();
  };

  // Matches for current sport & gender
  const sportMatches = useMemo(() => {
    return allMatches.filter(
      (m) => m.sportId === sportId && m.gender === gender
    );
  }, [allMatches, sportId, gender]);

  // Group into bracket rounds (last 4 rounds: R16, QF, SF, Final)
  const bracketColumns = useMemo(() => {
    const roundsMap = new Map<number, Match[]>();
    for (const m of sportMatches) {
      const list = roundsMap.get(m.round) ?? [];
      list.push(m);
      roundsMap.set(m.round, list);
    }

    const maxRound = Math.max(...sportMatches.map((m) => m.round), 0);
    // Take up to 4 rounds leading to final
    const targetRounds = [maxRound - 3, maxRound - 2, maxRound - 1, maxRound].filter(
      (r) => r >= 0
    );

    return targetRounds.map((r) => {
      const list = roundsMap.get(r) ?? [];
      return {
        roundNumber: r,
        roundName: list[0]?.roundName || `Round ${r + 1}`,
        matches: list.sort((a, b) => a.index - b.index),
      };
    });
  }, [sportMatches]);

  // Latest results (sample / completed matches)
  const latestResults = useMemo(() => {
    return allMatches
      .filter((m) => m.day === 1)
      .slice(0, 8)
      .map((m, idx) => ({
        ...m,
        scoreHome: (idx % 3) + 1,
        scoreAway: idx % 2,
      }));
  }, [allMatches]);

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8 space-y-10">
      {/* Page Header */}
      <div>
        <SampleTag label="Sample data: live simulation scores and draws" />
        <h1 className="mt-3 font-display text-4xl font-extrabold tracking-tight text-ink sm:text-5xl">
          Results and brackets
        </h1>
        <p className="mt-2 text-base text-muted max-w-2xl">
          Follow elimination brackets from the Round of 16 through to the championship finals.
        </p>
      </div>

      {/* Sport & Gender Filters */}
      <div className="flex flex-col gap-4 rounded-2xl border border-line bg-surface p-4 sm:p-5 shadow-sm sm:flex-row sm:items-center sm:justify-between">
        <div>
          <span className="block text-xs font-bold uppercase tracking-wider text-muted mb-2">
            Select Sport
          </span>
          <ChipRow label="Sport filters">
            {sports.map((s) => (
              <Chip
                key={s.id}
                active={sportId === s.id}
                onClick={() => updateFilters(s.id, gender)}
              >
                {s.name}
              </Chip>
            ))}
          </ChipRow>
        </div>

        <div>
          <span className="block text-xs font-bold uppercase tracking-wider text-muted mb-2">
            Category
          </span>
          <div className="flex items-center gap-2">
            <Chip
              active={gender === "male"}
              onClick={() => updateFilters(sportId, "male")}
            >
              Men
            </Chip>
            <Chip
              active={gender === "female"}
              onClick={() => updateFilters(sportId, "female")}
            >
              Women
            </Chip>
          </div>
        </div>
      </div>

      {/* Live Match Banner */}
      <Card className="border-[#A7DDCB] bg-[#E2F3EC] p-5">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap items-center gap-3">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[#0B6A52] px-3 py-0.5 text-xs font-bold text-white shadow-sm">
              <span className="h-2 w-2 rounded-full bg-white animate-pulse" />
              Live
            </span>
            <SportBadge sportId="football" size="sm" />
            <span className="font-display text-lg font-bold text-ink">
              AI 3C 1 – 1 BSCS 3C
            </span>
            <span className="text-xs font-semibold text-[#0B6A52]">
              Quarter-final · 22&apos;
            </span>
          </div>
          <span className="text-xs font-bold text-primary">
            Match Centre Active →
          </span>
        </div>
      </Card>

      {/* Knockout Bracket Section */}
      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-2xl font-bold text-ink capitalize">
            {sportId} · {gender === "male" ? "Men" : "Women"} · Bracket
          </h2>
          <GenderTag gender={gender} size="sm" />
        </div>

        <Card className="overflow-x-auto p-6 shadow-sm no-scrollbar">
          <div className="grid min-w-[880px] grid-cols-4 gap-6">
            {bracketColumns.map((col) => (
              <div key={col.roundNumber} className="flex flex-col">
                <div className="mb-4 text-center font-display text-xs font-bold uppercase tracking-wider text-muted border-b border-surface-alt pb-2">
                  {col.roundName}
                </div>
                <div className="flex flex-1 flex-col justify-around gap-4 py-2">
                  {col.matches.map((m) => {
                    const home = getTeamName(m.home);
                    const away = getTeamName(m.away);
                    const isFinished = m.status === "finished" || m.winner !== null;
                    const homeWon = m.winner && m.home && m.winner === m.home;
                    const awayWon = m.winner && m.away && m.winner === m.away;

                    return (
                      <div
                        key={m.id}
                        className="rounded-xl border border-line bg-surface-alt/70 p-3 shadow-xs hover:border-primary/50 transition-colors"
                      >
                        {/* Home team */}
                        <div
                          className={`flex items-center justify-between text-xs font-bold py-1 ${
                            homeWon ? "text-primary" : "text-ink"
                          }`}
                        >
                          <span className="truncate">{home}</span>
                          <span className="ml-2 font-mono">
                            {isFinished ? (homeWon ? 2 : 1) : "–"}
                          </span>
                        </div>

                        {/* Away team */}
                        <div
                          className={`flex items-center justify-between text-xs font-bold py-1 border-t border-line/40 ${
                            awayWon ? "text-primary" : "text-ink"
                          }`}
                        >
                          <span className="truncate">{away}</span>
                          <span className="ml-2 font-mono">
                            {isFinished ? (awayWon ? 2 : 0) : "–"}
                          </span>
                        </div>

                        {/* Timing footer */}
                        <div className="mt-2 border-t border-line/40 pt-1.5 text-[10px] text-muted flex items-center justify-between">
                          <span>
                            {m.day ? `Day ${m.day} · ${hhmm(m.start)}` : "Provisional"}
                          </span>
                          <span className="uppercase text-[9px] font-bold">
                            {m.venueId || "TBD"}
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        </Card>
        <p className="text-xs text-muted">
          💡 Swipe sideways on mobile devices. Exact times for later rounds lock in dynamically as winners emerge, with guaranteed 60-minute rest.
        </p>
      </section>

      {/* Latest Results Table */}
      <section className="space-y-4">
        <h2 className="font-display text-2xl font-bold text-ink">
          Latest results
        </h2>
        <Card className="overflow-hidden p-0 shadow-sm">
          <ResponsiveTable
            columns={[
              {
                header: "Time",
                cell: (row) => (
                  <span className="font-bold text-ink">{hhmm(row.start)}</span>
                ),
              },
              {
                header: "Sport",
                cell: (row) => <SportBadge sportId={row.sportId} size="sm" />,
              },
              {
                header: "Category",
                cell: (row) => <GenderTag gender={row.gender} size="sm" />,
              },
              {
                header: "Match",
                cell: (row) => (
                  <span className="font-semibold text-ink">
                    {getTeamName(row.home)}{" "}
                    <span className="font-normal text-muted">vs</span>{" "}
                    {getTeamName(row.away)}
                  </span>
                ),
              },
              {
                header: "Final Score",
                cell: (row) => (
                  <span className="font-display font-bold text-ink text-sm">
                    {row.scoreHome} – {row.scoreAway}
                  </span>
                ),
              },
            ]}
            data={latestResults}
            keyExtractor={(row) => row.id}
          />
        </Card>
      </section>
    </div>
  );
}

export default function ResultsPage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-7xl px-4 py-16 text-center text-sm text-muted">
          Loading knockout brackets...
        </div>
      }
    >
      <ResultsContent />
    </Suspense>
  );
}
