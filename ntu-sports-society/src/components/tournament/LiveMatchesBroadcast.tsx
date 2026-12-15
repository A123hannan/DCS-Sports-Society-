"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { Spinner } from "@/components/ui/Spinner";

export interface LiveMatchItem {
  id: string;
  sportId: string;
  sportName: string;
  sportColor: string;
  gender: string;
  roundName: string;
  homeTeamName: string;
  awayTeamName: string;
  venueName: string;
  day: number;
  startTimeFormatted: string;
  status: "scheduled" | "live" | "finished";
  score?: { home: number; away: number; note?: string } | null;
  winner?: string | null;
  assignment?: {
    umpireName: string;
    task: string;
  } | null;
  liveState?: {
    status: string;
    homeScore: number;
    awayScore: number;
    scoreNote: string;
    currentOver?: string;
    balls?: number;
    wickets?: number;
    battingTeam?: string;
    maxOvers?: number;
    innings?: 1 | 2;
    firstInningsScore?: { runs: number; wickets: number; team: "home" | "away" } | null;
    badmintonTargetPoints?: number;
    badmintonMaxSets?: number;
    badmintonSets?: { home: number; away: number }[];
    currentSetHome?: number;
    currentSetAway?: number;
    ttTargetPoints?: number;
    ttMaxGames?: number;
    ttGames?: { home: number; away: number }[];
    currentGameHome?: number;
    currentGameAway?: number;
    footballHalfMinutes?: number;
    footballPeriod?: string;
    basketballMaxQuarters?: number;
    basketballQuarterMinutes?: number;
    basketballQuarter?: number;
    matchSeconds?: number;
    recentEvents?: string[];
  } | null;
}

export function LiveMatchesBroadcast({ fullPage = false }: { fullPage?: boolean }) {
  const [liveMatches, setLiveMatches] = useState<LiveMatchItem[]>([]);
  const [isTournamentLive, setIsTournamentLive] = useState(true);
  const [checkingLive, setCheckingLive] = useState(true);
  const [lastUpdated, setLastUpdated] = useState<Date>(new Date());

  const fetchLiveMatches = async () => {
    try {
      const res = await fetch("/api/content", { cache: "no-store" });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Could not load current tournament broadcast.");
      }
      const isLive = data.tournament?.status === "live";
      setIsTournamentLive(isLive);
      const matches: LiveMatchItem[] = data.liveMatches || [];
      setLiveMatches(isLive ? matches.filter((match) => match.status === "live") : []);
      setLastUpdated(new Date());
    } catch (e) {
      console.warn("Could not poll live matches:", e);
    } finally {
      setCheckingLive(false);
    }
  };

  useEffect(() => {
    fetchLiveMatches();
    const interval = setInterval(() => {
      if (document.visibilityState === "visible") {
        fetchLiveMatches();
      }
    }, 3000); // Poll every 3 seconds when tab is visible
    return () => clearInterval(interval);
  }, []);

  // When no match is live or tournament not live: show the "Live Coming Soon" section
  if (liveMatches.length === 0) {
    return (
      <section className={`${fullPage ? "" : "mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 mb-10"}`}>
        <div className="overflow-hidden rounded-3xl border border-line bg-gradient-to-br from-white via-surface to-primary-soft/40 p-6 shadow-sm sm:p-8">
          {/* Header Bar */}
          <div className="flex flex-col items-start justify-between gap-4 border-b border-line pb-5 sm:flex-row sm:items-center">
            <div className="flex items-center gap-3">
              <span className="flex h-3.5 w-3.5 relative">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-amber-400 opacity-60"></span>
                <span className="relative inline-flex h-3.5 w-3.5 rounded-full bg-amber-500"></span>
              </span>
              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  <h2 className="font-display text-xl font-bold tracking-tight text-ink sm:text-2xl">
                    Live Matches
                  </h2>
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-200 bg-amber-50 px-2.5 py-0.5 text-xs font-bold text-amber-800">
                    {checkingLive && <Spinner size="xs" />}
                    <span>{checkingLive ? "Checking Live Feed…" : "Live Coming Soon"}</span>
                  </span>
                </div>
                <p className="mt-0.5 text-sm text-muted">
                  Live scores from NTU DCS Sports Gala
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <Link
                href="/schedule"
                className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-line bg-white px-3.5 py-1.5 text-sm font-bold text-ink transition-colors hover:bg-surface-alt"
              >
                <span>📅</span>
                <span>Full Schedule</span>
              </Link>
              <Link
                href="/live"
                className="inline-flex min-h-10 items-center gap-1.5 rounded-xl bg-primary px-4 py-1.5 text-sm font-bold text-white transition-colors hover:bg-blue-800"
              >
                <span>View all live matches</span>
              </Link>
            </div>
          </div>

          {/* Empty State Banner */}
          <div className="mt-8 flex flex-col items-center justify-center px-4 py-8 text-center">
            <div className="mb-4 flex h-16 w-16 items-center justify-center rounded-2xl border border-line bg-primary-soft text-3xl">
              📡
            </div>
            <h3 className="font-display text-xl font-bold tracking-tight text-ink">
              {isTournamentLive ? "No Matches Live Right Now" : "Tournament Live Coverage Coming Soon"}
            </h3>
            <p className="mt-2 max-w-lg text-sm leading-relaxed text-muted">
              {isTournamentLive
                ? "Live scorecards, ball-by-ball commentary, and court scores will stream here immediately once an official umpire begins a match."
                : "The DCS Sports Gala is not live yet. Real-time court scorecards and live broadcasts will activate as soon as the tournament commences."}
            </p>
            <div className="mt-6 inline-flex items-center gap-2 rounded-full border border-line bg-white/80 px-4 py-2 text-xs font-medium text-muted">
              <span className="h-2 w-2 animate-pulse rounded-full bg-emerald-500"></span>
              <span>Live scores appear here when an official starts a match.</span>
            </div>
          </div>
        </div>
      </section>
    );
  }

  return (
    <section className={`${fullPage ? "" : "mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 mb-10"}`}>
      <div className="overflow-hidden rounded-3xl border border-emerald-200 bg-gradient-to-br from-white via-emerald-50/40 to-primary-soft/40 p-5 shadow-sm sm:p-7">
        {/* Top Header Bar */}
        <div className="mb-6 flex flex-wrap items-center justify-between gap-4 border-b border-line pb-4">
          <div className="flex items-center gap-3">
            <span className="flex h-3.5 w-3.5 relative">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75"></span>
              <span className="relative inline-flex h-3.5 w-3.5 rounded-full bg-emerald-500"></span>
            </span>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="font-display text-xl font-bold tracking-tight text-ink sm:text-2xl">
                  Live Matches
                </h2>
                <span className="rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-xs font-extrabold text-emerald-800">
                  {liveMatches.length} ACTIVE MATCH{liveMatches.length > 1 ? "ES" : ""}
                </span>
              </div>
              <p className="mt-0.5 text-sm text-muted">
                Scores refresh automatically · Updated {lastUpdated.toLocaleTimeString()}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Link
              href="/live"
              className="inline-flex min-h-10 items-center rounded-xl bg-primary px-4 py-2 text-sm font-bold text-white transition-colors hover:bg-blue-800"
            >
              View all live matches
            </Link>
          </div>
        </div>

        {/* Live Matches Scorecard Grid */}
        <div className={`${fullPage ? "" : "max-h-[42rem] overflow-y-auto overscroll-contain pr-1"} grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3`}>
          {liveMatches.map((m) => {
            const isCricket = m.sportId.toLowerCase().includes("cricket");
            const isFootball = m.sportId.toLowerCase().includes("football");
            const isBasketball = m.sportId.toLowerCase().includes("basketball");
            const isRacket =
              m.sportId.toLowerCase().includes("badminton") ||
              m.sportId.toLowerCase().includes("tabletennis") ||
              m.sportId.toLowerCase().includes("tennis");

            return (
              <div
                key={m.id}
                className="relative flex flex-col justify-between overflow-hidden rounded-2xl border border-emerald-200 bg-white p-5 shadow-sm transition-shadow hover:shadow-md"
              >
                <div>
                  {/* Top tags */}
                  <div className="flex items-center justify-between mb-3 text-xs">
                    <span
                      className="font-extrabold uppercase tracking-wider px-2 py-0.5 rounded-md text-[11px]"
                      style={{
                        backgroundColor: `${m.sportColor}25`,
                        color: m.sportColor || "#38bdf8",
                        border: `1px solid ${m.sportColor}50`,
                      }}
                    >
                      {m.sportName} · {m.gender.toUpperCase()}
                    </span>
                    <span className="flex items-center gap-1 font-mono text-[11px] font-bold text-emerald-700">
                      <span className="h-2 w-2 animate-pulse rounded-full bg-emerald-500" />
                      LIVE
                    </span>
                  </div>

                  {/* Team vs Team Scoreboard */}
                  <div className="my-4 flex items-center justify-between gap-2 rounded-xl border border-line bg-surface-alt/60 p-3">
                    {/* Home Team */}
                    <div className="text-left flex-1 min-w-0">
                      <div className="truncate text-sm font-extrabold text-ink">
                        {m.homeTeamName}
                      </div>
                      <div className="mt-0.5 font-mono text-2xl font-black text-primary sm:text-3xl">
                        {m.liveState?.homeScore ?? 0}
                        {isCricket && (
                          <span className="text-sm font-semibold text-muted">
                            /{m.liveState?.wickets ?? 0}
                          </span>
                        )}
                      </div>
                      {isCricket && m.liveState?.firstInningsScore && m.liveState.firstInningsScore.team === "home" && (
                        <div className="font-mono text-[10px] text-muted">
                          1st Inn: {m.liveState.firstInningsScore.runs}/{m.liveState.firstInningsScore.wickets}
                        </div>
                      )}
                      {m.liveState?.battingTeam === "home" && isCricket && (
                        <span className="mt-0.5 block text-[10px] font-bold uppercase tracking-wider text-emerald-700">
                          🏏 Batting
                        </span>
                      )}
                    </div>

                    <div className="rounded-lg bg-white px-2 py-1 font-mono text-[10px] font-black text-muted">
                      VS
                    </div>

                    {/* Away Team */}
                    <div className="text-right flex-1 min-w-0">
                      <div className="truncate text-sm font-extrabold text-ink">
                        {m.awayTeamName}
                      </div>
                      <div className="mt-0.5 font-mono text-2xl font-black text-primary sm:text-3xl">
                        {m.liveState?.awayScore ?? 0}
                        {isCricket && m.liveState?.innings === 2 && m.liveState?.battingTeam === "away" && (
                          <span className="text-sm font-semibold text-muted">
                            /{m.liveState?.wickets ?? 0}
                          </span>
                        )}
                      </div>
                      {isCricket && m.liveState?.firstInningsScore && m.liveState.firstInningsScore.team === "away" && (
                        <div className="font-mono text-[10px] text-muted">
                          1st Inn: {m.liveState.firstInningsScore.runs}/{m.liveState.firstInningsScore.wickets}
                        </div>
                      )}
                      {m.liveState?.battingTeam === "away" && isCricket && (
                        <span className="mt-0.5 block text-[10px] font-bold uppercase tracking-wider text-emerald-700">
                          🏏 Batting
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Cricket Target Banner if in Innings 2 */}
                  {isCricket && m.liveState?.innings === 2 && m.liveState?.firstInningsScore && (
                    <div className="mb-3 flex items-center justify-between rounded-xl border border-amber-200 bg-gradient-to-r from-amber-50 via-emerald-50 to-amber-50 p-2.5 font-mono text-xs">
                      <div className="flex items-center gap-1.5 font-black text-amber-800">
                        <span>🎯 TARGET:</span>
                        <span className="text-sm font-black text-ink">{m.liveState.firstInningsScore.runs + 1}</span>
                      </div>
                      <div className="text-emerald-300 font-bold text-[11px]">
                        Need <strong className="text-ink text-xs">{Math.max(0, m.liveState.firstInningsScore.runs + 1 - (m.liveState.battingTeam === "home" ? (m.liveState.homeScore ?? 0) : (m.liveState.awayScore ?? 0)))}</strong> from <strong className="text-ink text-xs">{Math.max(0, ((m.liveState.maxOvers || 6) * 6) - (m.liveState.balls ?? 0))}</strong> balls
                      </div>
                    </div>
                  )}

                  {/* Sport Specific Details */}
                  {isCricket && m.liveState?.currentOver && (
                    <div className="mb-2 flex items-center justify-between rounded-lg border border-line bg-surface-alt/60 px-2 py-1.5 text-center font-mono text-xs text-muted">
                      <span>Overs: <strong className="text-emerald-300">{m.liveState.currentOver}</strong> / {m.liveState.maxOvers || 6}.0</span>
                      <span>Balls: <strong className="text-ink">{m.liveState.balls ?? 0}</strong></span>
                      <span className="font-bold text-amber-800">Inn {m.liveState.innings || 1}/2</span>
                    </div>
                  )}

                  {isFootball && (
                    <div className="mb-2 flex items-center justify-between rounded-lg border border-line bg-surface-alt/60 px-2 py-1.5 text-center font-mono text-xs text-muted">
                      <span>Period: <strong className="text-amber-800">{m.liveState?.footballPeriod || "1st Half"}</strong></span>
                      <span>Half: <strong className="text-ink">{m.liveState?.footballHalfMinutes || 15}m</strong></span>
                      {m.liveState?.scoreNote && <span className="max-w-[120px] truncate text-emerald-800">{m.liveState.scoreNote}</span>}
                    </div>
                  )}

                  {isBasketball && (
                    <div className="mb-2 flex items-center justify-between rounded-lg border border-line bg-surface-alt/60 px-2 py-1.5 text-center font-mono text-xs text-muted">
                      <span>Quarter: <strong className="text-amber-800">Q{m.liveState?.basketballQuarter || 1}</strong> of {m.liveState?.basketballMaxQuarters || 4}</span>
                      <span>Length: <strong className="text-ink">{m.liveState?.basketballQuarterMinutes || 8}m</strong></span>
                    </div>
                  )}

                  {isRacket && (
                    <div className="mb-2 flex items-center justify-between rounded-lg border border-line bg-surface-alt/60 px-2 py-1.5 text-center font-mono text-xs text-muted">
                      <span>{m.liveState?.badmintonSets ? `Sets: ${m.liveState.badmintonSets.length + 1}/${m.liveState.badmintonMaxSets || 3}` : m.liveState?.ttGames ? `Games: ${m.liveState.ttGames.length + 1}/${m.liveState.ttMaxGames || 5}` : "Match Live"}</span>
                      {m.liveState?.scoreNote ? (
                        <span className="max-w-[150px] truncate text-amber-800">{m.liveState.scoreNote}</span>
                      ) : (
                        <span className="text-emerald-800">Target {m.liveState?.badmintonTargetPoints || m.liveState?.ttTargetPoints || 21} pts</span>
                      )}
                    </div>
                  )}

                  {/* Recent Ball / Event Ticker */}
                  {m.liveState?.recentEvents && m.liveState.recentEvents.length > 0 && (
                    <div className="mt-2.5 flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-2 text-xs text-emerald-800">
                      <span className="animate-pulse">⚡</span>
                      <span className="truncate font-medium">{m.liveState.recentEvents[0]}</span>
                    </div>
                  )}
                </div>

                {/* Footer Details */}
                <div className="mt-3 flex items-center justify-between border-t border-line pt-3 text-[11px] text-muted">
                  <span className="truncate">
                    {m.assignment?.umpireName ? (
                      <>
                        Official: <strong className="text-ink">{m.assignment.umpireName}</strong>
                      </>
                    ) : (
                      <>
                        Venue: <strong className="text-ink">{m.venueName}</strong>
                      </>
                    )}
                  </span>
                  <span className="ml-2 truncate text-[10px] text-muted">
                    {m.roundName}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
