"use client";

import React, { Suspense, useState, useMemo, useEffect } from "react";
import { useSearchParams, useRouter } from "next/navigation";
import { getClasses, getSports } from "@/lib/data";
import { SportBadge } from "@/components/ui/SportBadge";
import { Chip, ChipRow } from "@/components/ui/Chip";
import { Card } from "@/components/ui/Card";
import { ResponsiveTable } from "@/components/ui/ResponsiveTable";
import { Spinner } from "@/components/ui/Spinner";
import { formatTime12Hour } from "@/lib/scheduler";
import type { Gender, Match } from "@/lib/types";

function ResultsContent() {
  const searchParams = useSearchParams();
  const router = useRouter();

  const sports = getSports();
  const classes = getClasses();
  const classMap = new Map(classes.map((c) => [c.id, c.name]));

  const initialSport = searchParams.get("sport") || "football";
  const initialGender = (searchParams.get("g") || "male") as Gender;

  const [sportId, setSportId] = useState(initialSport);
  const [gender, setGender] = useState<Gender>(initialGender);
  const [matches, setMatches] = useState<Match[]>([]);
  const [isLive, setIsLive] = useState(false);
  const [isLoaded, setIsLoaded] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/schedule", { cache: "no-store" })
      .then(async (response) => {
        const data = await response.json();
        if (!response.ok) {
          throw new Error(data.error || "Could not load tournament results.");
        }
        if (cancelled) return;
        setMatches(Array.isArray(data.matches) ? (data.matches as Match[]) : []);
        setIsLive(data.tournament?.status === "live");
      })
      .catch((error: unknown) => {
        if (!cancelled) {
          setLoadError(error instanceof Error ? error.message : "Could not load tournament results.");
        }
      })
      .finally(() => {
        if (!cancelled) setIsLoaded(true);
      });
    return () => {
      cancelled = true;
    };
  }, []);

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

  const getBracketSlotName = (match: Match, side: 0 | 1) => {
    const teamId = side === 0 ? match.home : match.away;
    if (teamId) return getTeamName(teamId);
    const feeder = match.feeders?.[side];
    if (!feeder) return "TBD";
    if ("group" in feeder) {
      const suffix = feeder.group.split("-").pop()?.toUpperCase() || feeder.group;
      return suffix === "QUAL" ? `Qualifier #${feeder.rank}` : `Group ${suffix} #${feeder.rank}`;
    }
    if ("match" in feeder) {
      const src = matches.find((m) => m.id === feeder.match);
      const role = feeder.outcome === "loser" ? "Loser" : "Winner";
      return src ? `${role} ${src.roundName} #${src.index + 1}` : `${role} TBD`;
    }
    return "TBD";
  };

  // Matches for current sport & gender
  const sportMatches = useMemo(() => {
    return matches.filter(
      (m) => m.sportId === sportId && m.gender === gender
    );
  }, [matches, sportId, gender]);

  // Qualification / League Standings when matches carry groupId
  const standings = useMemo(() => {
    const grouped = sportMatches.filter((m) => Boolean(m.groupId));
    if (grouped.length === 0) return null;

    const qualifierCount = sportMatches.reduce((mx, m) => {
      for (const f of m.feeders ?? []) {
        if ("group" in f) mx = Math.max(mx, f.rank);
      }
      return mx;
    }, 0);

    const stats = new Map<
      string,
      { teamId: string; played: number; wins: number; losses: number; points: number; diff: number; scored: number }
    >();
    const ensure = (teamId: string) => {
      let row = stats.get(teamId);
      if (!row) {
        row = { teamId, played: 0, wins: 0, losses: 0, points: 0, diff: 0, scored: 0 };
        stats.set(teamId, row);
      }
      return row;
    };

    for (const m of grouped) {
      if (m.home) ensure(m.home);
      if (m.away) ensure(m.away);
      if (m.status !== "finished" || !m.home || !m.away) continue;
      const h = ensure(m.home);
      const a = ensure(m.away);
      h.played += 1;
      a.played += 1;
      const hs = m.score?.home ?? 0;
      const as = m.score?.away ?? 0;
      h.scored += hs;
      a.scored += as;
      h.diff += hs - as;
      a.diff += as - hs;
      if (m.winner === m.home) {
        h.wins += 1;
        h.points += 2;
        a.losses += 1;
      } else if (m.winner === m.away) {
        a.wins += 1;
        a.points += 2;
        h.losses += 1;
      } else {
        h.points += 1;
        a.points += 1;
      }
    }

    const rows = [...stats.values()].sort(
      (a, b) =>
        b.points - a.points ||
        b.wins - a.wins ||
        b.diff - a.diff ||
        b.scored - a.scored ||
        a.teamId.localeCompare(b.teamId)
    );
    const allQualFinished =
      grouped.length > 0 && grouped.every((m) => m.status === "finished");
    return { rows, qualifierCount, allQualFinished };
  }, [sportMatches]);

  // Group into bracket/stage rounds sorted chronologically by round number
  const bracketColumns = useMemo(() => {
    const roundsMap = new Map<number, Match[]>();
    for (const m of sportMatches) {
      const list = roundsMap.get(m.round) ?? [];
      list.push(m);
      roundsMap.set(m.round, list);
    }

    const sortedRounds = [...roundsMap.keys()].sort((a, b) => a - b);
    return sortedRounds.map((r) => {
      const list = roundsMap.get(r) ?? [];
      return {
        roundNumber: r,
        roundName: list[0]?.roundName || `Round ${r + 1}`,
        matches: list.sort((a, b) => a.index - b.index),
      };
    });
  }, [sportMatches]);

  // Latest results (completed matches or day 1 matches with scores)
  const latestResults = useMemo(() => {
    const finished = matches.filter((m) => m.status === "finished");
    return finished.map((m) => ({
      ...m,
      scoreHome: m.score?.home ?? 0,
      scoreAway: m.score?.away ?? 0,
    }));
  }, [matches]);

  if (!isLoaded) {
    return (
      <div
        role="status"
        className="mx-auto flex max-w-7xl flex-col items-center justify-center gap-3 px-4 py-20 text-center text-sm font-medium text-muted"
      >
        <Spinner size="lg" className="text-primary" />
        <span>Loading tournament results...</span>
      </div>
    );
  }

  if (loadError) {
    return (
      <main className="mx-auto max-w-7xl px-4 py-16">
        <h1 className="font-display text-4xl font-extrabold text-ink">Results and brackets</h1>
        <p role="alert" className="mt-4 rounded-xl border border-line bg-surface p-5 text-sm text-muted">
          {loadError}
        </p>
      </main>
    );
  }

  if (!isLive) {
    return (
      <main className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
        <h1 className="font-display text-4xl font-extrabold tracking-tight text-ink sm:text-5xl">
          Results and brackets
        </h1>
        <Card className="mt-8 max-w-2xl p-6 sm:p-8">
          <h2 className="font-display text-2xl font-bold text-ink">Not published yet</h2>
          <p className="mt-2 text-sm leading-relaxed text-muted">
            Tournament brackets and results will appear here when the tournament goes live.
          </p>
        </Card>
      </main>
    );
  }

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8 space-y-10">
      {/* Page Header */}
      <div>
        <div className="flex items-center gap-2 mb-2">
          <span className="inline-flex items-center rounded-full border border-primary/25 bg-primary-soft px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wider text-primary">
            Official tournament draw
          </span>
          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
            Tournament live
          </span>
        </div>
        <h1 className="mt-2 font-display text-4xl font-extrabold tracking-tight text-ink sm:text-5xl">
          Results and brackets
        </h1>
        <p className="mt-2 text-base text-muted max-w-2xl">
          Follow elimination brackets from the preliminary rounds through to the championship finals.
        </p>
      </div>

      {/* Sport & Gender Filters */}
      <div className="flex min-w-0 flex-col gap-4 rounded-2xl border border-line bg-surface p-4 sm:p-5 shadow-sm sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0 flex-1">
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

        <div className="shrink-0">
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

      {/* Qualification Standings (shown when division uses league / qualification stage) */}
      {standings && standings.rows.length > 0 && (
        <section className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-2xl font-bold text-ink">
                Winners, Points &amp; Top Teams
              </h2>
              <p className="text-xs text-muted mt-0.5">
                Ranked by Points (2 pts/win, 1 pt/tie) → Wins → Net Margin (Diff) → Total Scored.
              </p>
            </div>
            {standings.qualifierCount > 0 && (
              <span className="rounded-full bg-emerald-50 border border-emerald-200 px-3 py-1 text-xs font-bold text-emerald-700">
                Top {standings.qualifierCount} Qualify
              </span>
            )}
          </div>
          <Card className="overflow-hidden p-0">
            <ResponsiveTable
              columns={[
                {
                  header: "Rank",
                  cell: (row) => {
                    const rank = standings.rows.indexOf(row) + 1;
                    const qualifies =
                      standings.allQualFinished &&
                      standings.qualifierCount > 0 &&
                      rank <= standings.qualifierCount;
                    return (
                      <span
                        className={`inline-flex items-center gap-1.5 font-mono font-bold ${qualifies ? "text-emerald-700" : "text-muted"
                          }`}
                      >
                        #{rank}
                        {qualifies && (
                          <span className="rounded bg-emerald-100 px-1.5 py-0.5 text-[10px] font-extrabold text-emerald-800">
                            Q
                          </span>
                        )}
                      </span>
                    );
                  },
                },
                {
                  header: "Class / Team",
                  cell: (row) => (
                    <span className="font-bold text-ink">{getTeamName(row.teamId)}</span>
                  ),
                },
                { header: "P", accessorKey: "played" },
                { header: "W", accessorKey: "wins" },
                { header: "L", accessorKey: "losses" },
                {
                  header: "Win %",
                  cell: (row) => (
                    <span className="font-mono text-xs text-muted">
                      {row.played > 0 ? `${Math.round((row.wins / row.played) * 100)}%` : "0%"}
                    </span>
                  ),
                },
                {
                  header: "Diff",
                  cell: (row) => (
                    <span className="font-mono text-xs">
                      {row.diff > 0 ? `+${row.diff}` : row.diff}
                    </span>
                  ),
                },
                {
                  header: "Pts",
                  cell: (row) => <span className="font-mono font-bold text-ink">{row.points}</span>,
                },
              ]}
              data={standings.rows}
              keyExtractor={(row) => row.teamId}
            />
          </Card>
        </section>
      )}

      {/* Brackets View */}
      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-2xl font-bold text-ink">
            Tournament Bracket
          </h2>
          <span className="text-xs text-muted">
            Swipe sideways on mobile to follow bracket progression
          </span>
        </div>

        {bracketColumns.length > 0 && (
          <div className="flex flex-wrap items-center gap-2 rounded-lg border border-border bg-surface-muted/40 px-3 py-2 text-xs">
            <span className="font-semibold text-muted uppercase tracking-wide mr-1">
              Stage Flow:
            </span>
            {bracketColumns.map((col, idx) => (
              <span key={col.roundNumber} className="inline-flex items-center gap-2">
                <span className="rounded-md bg-primary-soft px-2 py-0.5 font-semibold text-primary">
                  {col.roundName} ({col.matches.length})
                </span>
                {idx < bracketColumns.length - 1 && (
                  <span className="text-muted">→</span>
                )}
              </span>
            ))}
          </div>
        )}

        <div className="w-full min-w-0 max-w-full overflow-x-auto pb-4">
          <div className="inline-flex gap-6 min-w-full">
            {bracketColumns.map((col) => (
              <div key={col.roundNumber} className="w-64 flex-shrink-0 space-y-4">
                <div className="text-center">
                  <span className="rounded-full bg-primary-soft px-3 py-1 text-xs font-bold text-primary uppercase tracking-wider">
                    {col.roundName}
                  </span>
                  <div className="text-[11px] text-muted mt-1">
                    {col.matches.length} {col.matches.length === 1 ? "match" : "matches"}
                  </div>
                </div>

                <div className="space-y-3">
                  {col.matches.map((m) => {
                    const homeName = getBracketSlotName(m, 0);
                    const awayName = getBracketSlotName(m, 1);
                    const isWinnerHome = m.winner && (m.winner === m.home || m.winner === homeName);
                    const isWinnerAway = m.winner && (m.winner === m.away || m.winner === awayName);

                    return (
                      <Card
                        key={m.id}
                        className={`p-3 transition-all ${m.status === "live"
                            ? "border-emerald-500 bg-emerald-500/5 ring-1 ring-emerald-500/30"
                            : "hover:border-primary/40"
                          }`}
                      >
                        <div className="flex items-center justify-between text-[11px] text-muted mb-2">
                          <span className="font-mono">Day {m.day} · {formatTime12Hour(m.start)}</span>
                          {m.status === "live" ? (
                            <span className="font-bold text-emerald-600 flex items-center gap-1">
                              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                              LIVE
                            </span>
                          ) : m.status === "finished" ? (
                            <span className="font-bold text-slate-600">Finished</span>
                          ) : (
                            <span>{m.venueId}</span>
                          )}
                        </div>

                        <div className="space-y-1.5 text-xs">
                          <div
                            className={`flex items-center justify-between p-1.5 rounded-lg ${isWinnerHome ? "bg-emerald-100 font-extrabold text-emerald-900" : "text-ink"
                              }`}
                          >
                            <span className="truncate">{homeName}</span>
                            <div className="flex items-center gap-1">
                              {isWinnerHome && <span>🏆</span>}
                              {m.score && (
                                <span className="font-mono font-bold">{m.score.home}</span>
                              )}
                            </div>
                          </div>

                          <div
                            className={`flex items-center justify-between p-1.5 rounded-lg ${isWinnerAway ? "bg-emerald-100 font-extrabold text-emerald-900" : "text-ink"
                              }`}
                          >
                            <span className="truncate">{awayName}</span>
                            <div className="flex items-center gap-1">
                              {isWinnerAway && <span>🏆</span>}
                              {m.score && (
                                <span className="font-mono font-bold">{m.score.away}</span>
                              )}
                            </div>
                          </div>
                        </div>
                      </Card>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Latest Match Results Table */}
      <section className="space-y-4 pt-6 border-t border-line">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-2xl font-bold text-ink">
            Latest results
          </h2>
          <span className="text-xs text-muted">
            Official confirmed fixture outcomes
          </span>
        </div>

        <Card className="overflow-hidden p-0">
          <ResponsiveTable
            columns={[
              {
                header: "Match",
                cell: (row) => (
                  <div className="font-bold text-ink flex items-center gap-2">
                    <SportBadge sportId={row.sportId} size="sm" />
                    <span>{getTeamName(row.home)} vs {getTeamName(row.away)}</span>
                  </div>
                ),
              },
              {
                header: "Result / Score",
                cell: (row) => (
                  <div className="font-mono font-bold text-ink">
                    {row.scoreHome} - {row.scoreAway}
                  </div>
                ),
              },
              {
                header: "Winner",
                cell: (row) => (
                  row.winner ? (
                    <span className="font-bold text-emerald-700">🏆 {row.winner}</span>
                  ) : (
                    <span className="text-muted text-xs">Concluded</span>
                  )
                ),
              },
              {
                header: "Round",
                accessorKey: "roundName",
              },
              {
                header: "Day",
                cell: (row) => <span className="font-medium text-ink">Day {row.day}</span>,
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
          Loading tournament results and brackets...
        </div>
      }
    >
      <ResultsContent />
    </Suspense>
  );
}
