"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";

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

export function LiveMatchesBroadcast() {
  const [liveMatches, setLiveMatches] = useState<LiveMatchItem[]>([]);
  const [isTournamentLive, setIsTournamentLive] = useState(true);
  const [loading, setLoading] = useState(true);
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
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchLiveMatches();
    const interval = setInterval(fetchLiveMatches, 3000); // Poll every 3 seconds for live action
    return () => clearInterval(interval);
  }, []);

  // When no match is live or tournament not live: show the "Live Coming Soon" section
  if (liveMatches.length === 0) {
    return (
      <section className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 mb-10">
        <div className="rounded-3xl bg-slate-950 border border-slate-800 p-6 sm:p-8 shadow-2xl relative overflow-hidden">
          {/* Subtle background glow */}
          <div className="absolute top-0 right-0 -mr-16 -mt-16 w-64 h-64 bg-emerald-500/10 rounded-full blur-3xl pointer-events-none" />
          <div className="absolute bottom-0 left-0 -ml-16 -mb-16 w-64 h-64 bg-amber-500/10 rounded-full blur-3xl pointer-events-none" />

          {/* Header Bar */}
          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 border-b border-slate-800/80 pb-5">
            <div className="flex items-center gap-3">
              <span className="flex h-3.5 w-3.5 relative">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-amber-400 opacity-60"></span>
                <span className="relative inline-flex rounded-full h-3.5 w-3.5 bg-amber-500"></span>
              </span>
              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  <h2 className="text-xl sm:text-2xl font-black text-white tracking-tight uppercase">
                    Live Match Broadcast Center
                  </h2>
                  <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-amber-500/20 text-amber-300 border border-amber-500/30">
                    Live Coming Soon
                  </span>
                </div>
                <p className="text-xs text-slate-400 mt-0.5">
                  Real-time court scoring & ball-by-ball scorecards across NTU DCS Sports Gala
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <Link
                href="/schedule"
                className="px-3.5 py-1.5 rounded-xl text-xs font-bold bg-slate-900 hover:bg-slate-800 text-white border border-slate-700 transition-all flex items-center gap-1.5"
              >
                <span>📅</span>
                <span>View Full Schedule</span>
              </Link>
              <Link
                href="/scorer"
                className="px-3.5 py-1.5 rounded-xl text-xs font-bold bg-amber-500/10 text-amber-300 border border-amber-500/30 hover:bg-amber-500/20 transition-all flex items-center gap-1.5"
              >
                <span>⚖️</span>
                <span>Scorer Portal</span>
              </Link>
            </div>
          </div>

          {/* Empty State Banner */}
          <div className="mt-8 flex flex-col items-center justify-center py-8 px-4 text-center">
            <div className="h-16 w-16 rounded-2xl bg-slate-900 border border-slate-800 flex items-center justify-center text-3xl mb-4 shadow-inner">
              📡
            </div>
            <h3 className="text-xl font-bold text-white tracking-tight">
              {isTournamentLive ? "No Matches Live Right Now" : "Tournament Live Coverage Coming Soon"}
            </h3>
            <p className="mt-2 max-w-lg text-sm text-slate-400 leading-relaxed">
              {isTournamentLive
                ? "Live scorecards, ball-by-ball commentary, and court scores will stream here immediately once an official umpire begins a match."
                : "The DCS Sports Gala is not live yet. Real-time court scorecards and live broadcasts will activate as soon as the tournament commences."}
            </p>
            <div className="mt-6 inline-flex items-center gap-2 px-4 py-2 rounded-full bg-slate-900/90 border border-slate-800 text-xs font-medium text-slate-300">
              <span className="h-2 w-2 rounded-full bg-emerald-400 animate-pulse"></span>
              <span>Live Court Network Connected · Awaiting Official Scorecard Activation</span>
            </div>
          </div>
        </div>
      </section>
    );
  }

  return (
    <section className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 mb-10">
      <div className="rounded-3xl bg-slate-950 border-2 border-emerald-500/60 p-5 sm:p-7 shadow-2xl relative overflow-hidden">
        {/* Top Header Bar */}
        <div className="flex flex-wrap items-center justify-between gap-4 mb-6 border-b border-slate-800 pb-4">
          <div className="flex items-center gap-3">
            <span className="flex h-3.5 w-3.5 relative">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
              <span className="relative inline-flex rounded-full h-3.5 w-3.5 bg-emerald-500"></span>
            </span>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-xl sm:text-2xl font-black text-white tracking-tight uppercase">
                  Live Match Center & Scorecard
                </h2>
                <span className="px-2.5 py-0.5 rounded-full text-xs font-extrabold bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 animate-pulse">
                  {liveMatches.length} ACTIVE MATCH{liveMatches.length > 1 ? "ES" : ""}
                </span>
              </div>
              <p className="text-xs text-slate-400 mt-0.5">
                Real-time scoring broadcast across all university grounds & courts · Auto-refreshed {lastUpdated.toLocaleTimeString()}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <Link
              href="/schedule"
              className="px-3 py-1.5 rounded-xl text-xs font-bold bg-slate-900 hover:bg-slate-800 text-slate-300 border border-slate-700 transition-all flex items-center gap-1.5"
            >
              <span>📅</span>
              <span>Draw</span>
            </Link>
            <Link
              href="/scorer"
              className="px-3.5 py-1.5 rounded-xl text-xs font-bold bg-amber-500/10 text-amber-300 border border-amber-500/30 hover:bg-amber-500/20 transition-all flex items-center gap-1.5"
            >
              <span>⚖️</span>
              <span>Scorer Panel</span>
            </Link>
          </div>
        </div>

        {/* Live Matches Scorecard Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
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
                className="rounded-2xl bg-slate-900 border-2 border-emerald-500/40 p-5 shadow-2xl relative overflow-hidden hover:border-emerald-400 transition-all flex flex-col justify-between"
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
                    <span className="font-mono text-emerald-400 font-bold text-[11px] flex items-center gap-1">
                      <span className="h-2 w-2 rounded-full bg-emerald-400 animate-pulse" />
                      LIVE
                    </span>
                  </div>

                  {/* Team vs Team Scoreboard */}
                  <div className="flex items-center justify-between my-4 gap-2 bg-slate-950/60 rounded-xl p-3 border border-slate-800">
                    {/* Home Team */}
                    <div className="text-left flex-1 min-w-0">
                      <div className="text-sm font-extrabold text-white truncate">
                        {m.homeTeamName}
                      </div>
                      <div className="text-2xl sm:text-3xl font-black text-amber-400 font-mono mt-0.5">
                        {m.liveState?.homeScore ?? 0}
                        {isCricket && (
                          <span className="text-sm font-semibold text-slate-400">
                            /{m.liveState?.wickets ?? 0}
                          </span>
                        )}
                      </div>
                      {isCricket && m.liveState?.firstInningsScore && m.liveState.firstInningsScore.team === "home" && (
                        <div className="text-[10px] text-slate-400 font-mono">
                          1st Inn: {m.liveState.firstInningsScore.runs}/{m.liveState.firstInningsScore.wickets}
                        </div>
                      )}
                      {m.liveState?.battingTeam === "home" && isCricket && (
                        <span className="text-[10px] font-bold text-emerald-400 uppercase tracking-wider block mt-0.5">
                          🏏 Batting
                        </span>
                      )}
                    </div>

                    <div className="px-2 py-1 rounded-lg bg-slate-900 text-[10px] font-black text-slate-500 font-mono">
                      VS
                    </div>

                    {/* Away Team */}
                    <div className="text-right flex-1 min-w-0">
                      <div className="text-sm font-extrabold text-white truncate">
                        {m.awayTeamName}
                      </div>
                      <div className="text-2xl sm:text-3xl font-black text-amber-400 font-mono mt-0.5">
                        {m.liveState?.awayScore ?? 0}
                        {isCricket && m.liveState?.innings === 2 && m.liveState?.battingTeam === "away" && (
                          <span className="text-sm font-semibold text-slate-400">
                            /{m.liveState?.wickets ?? 0}
                          </span>
                        )}
                      </div>
                      {isCricket && m.liveState?.firstInningsScore && m.liveState.firstInningsScore.team === "away" && (
                        <div className="text-[10px] text-slate-400 font-mono">
                          1st Inn: {m.liveState.firstInningsScore.runs}/{m.liveState.firstInningsScore.wickets}
                        </div>
                      )}
                      {m.liveState?.battingTeam === "away" && isCricket && (
                        <span className="text-[10px] font-bold text-emerald-400 uppercase tracking-wider block mt-0.5">
                          🏏 Batting
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Cricket Target Banner if in Innings 2 */}
                  {isCricket && m.liveState?.innings === 2 && m.liveState?.firstInningsScore && (
                    <div className="mb-3 p-2.5 rounded-xl bg-gradient-to-r from-amber-500/20 via-emerald-500/15 to-amber-500/20 border border-amber-400/50 flex items-center justify-between text-xs font-mono shadow-md">
                      <div className="flex items-center gap-1.5 font-black text-amber-300">
                        <span>🎯 TARGET:</span>
                        <span className="text-sm text-white font-black">{m.liveState.firstInningsScore.runs + 1}</span>
                      </div>
                      <div className="text-emerald-300 font-bold text-[11px]">
                        Need <strong className="text-white text-xs">{Math.max(0, m.liveState.firstInningsScore.runs + 1 - (m.liveState.battingTeam === "home" ? (m.liveState.homeScore ?? 0) : (m.liveState.awayScore ?? 0)))}</strong> from <strong className="text-white text-xs">{Math.max(0, ((m.liveState.maxOvers || 6) * 6) - (m.liveState.balls ?? 0))}</strong> balls
                      </div>
                    </div>
                  )}

                  {/* Sport Specific Details */}
                  {isCricket && m.liveState?.currentOver && (
                    <div className="text-xs text-center text-slate-300 font-mono mb-2 bg-slate-950/40 py-1.5 px-2 rounded-lg border border-slate-800/60 flex items-center justify-between">
                      <span>Overs: <strong className="text-emerald-300">{m.liveState.currentOver}</strong> / {m.liveState.maxOvers || 6}.0</span>
                      <span>Balls: <strong className="text-white">{m.liveState.balls ?? 0}</strong></span>
                      <span className="text-amber-400 font-bold">Inn {m.liveState.innings || 1}/2</span>
                    </div>
                  )}

                  {isFootball && (
                    <div className="text-xs text-center text-slate-300 font-mono mb-2 bg-slate-950/40 py-1.5 px-2 rounded-lg border border-slate-800/60 flex items-center justify-between">
                      <span>Period: <strong className="text-amber-300">{m.liveState?.footballPeriod || "1st Half"}</strong></span>
                      <span>Half: <strong className="text-white">{m.liveState?.footballHalfMinutes || 15}m</strong></span>
                      {m.liveState?.scoreNote && <span className="text-emerald-300 truncate max-w-[120px]">{m.liveState.scoreNote}</span>}
                    </div>
                  )}

                  {isBasketball && (
                    <div className="text-xs text-center text-slate-300 font-mono mb-2 bg-slate-950/40 py-1.5 px-2 rounded-lg border border-slate-800/60 flex items-center justify-between">
                      <span>Quarter: <strong className="text-amber-300">Q{m.liveState?.basketballQuarter || 1}</strong> of {m.liveState?.basketballMaxQuarters || 4}</span>
                      <span>Length: <strong className="text-white">{m.liveState?.basketballQuarterMinutes || 8}m</strong></span>
                    </div>
                  )}

                  {isRacket && (
                    <div className="text-xs text-center text-slate-300 font-mono mb-2 bg-slate-950/40 py-1.5 px-2 rounded-lg border border-slate-800/60 flex items-center justify-between">
                      <span>{m.liveState?.badmintonSets ? `Sets: ${m.liveState.badmintonSets.length + 1}/${m.liveState.badmintonMaxSets || 3}` : m.liveState?.ttGames ? `Games: ${m.liveState.ttGames.length + 1}/${m.liveState.ttMaxGames || 5}` : "Match Live"}</span>
                      {m.liveState?.scoreNote ? (
                        <span className="text-amber-300 truncate max-w-[150px]">{m.liveState.scoreNote}</span>
                      ) : (
                        <span className="text-emerald-300">Target {m.liveState?.badmintonTargetPoints || m.liveState?.ttTargetPoints || 21} pts</span>
                      )}
                    </div>
                  )}

                  {/* Recent Ball / Event Ticker */}
                  {m.liveState?.recentEvents && m.liveState.recentEvents.length > 0 && (
                    <div className="mt-2.5 p-2 rounded-xl bg-slate-950/90 border border-emerald-900/40 text-xs text-emerald-300 flex items-center gap-2">
                      <span className="animate-pulse">⚡</span>
                      <span className="truncate font-medium">{m.liveState.recentEvents[0]}</span>
                    </div>
                  )}
                </div>

                {/* Footer Details */}
                <div className="mt-3 pt-3 border-t border-slate-800/80 text-[11px] text-slate-400 flex items-center justify-between">
                  <span className="truncate">
                    {m.assignment?.umpireName ? (
                      <>
                        Official: <strong className="text-slate-200">{m.assignment.umpireName}</strong>
                      </>
                    ) : (
                      <>
                        Venue: <strong className="text-slate-200">{m.venueName}</strong>
                      </>
                    )}
                  </span>
                  <span className="text-slate-500 text-[10px] truncate ml-2">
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
