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
    recentEvents?: string[];
  } | null;
}

export function LiveMatchesBroadcast() {
  const [liveMatches, setLiveMatches] = useState<LiveMatchItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [lastUpdated, setLastUpdated] = useState<Date>(new Date());

  const fetchLiveMatches = async () => {
    try {
      const res = await fetch("/api/content", { cache: "no-store" });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Could not load current tournament broadcast.");
      }
      const matches: LiveMatchItem[] = data.liveMatches || [];
      setLiveMatches(data.tournament?.status === "live"
        ? matches.filter((match) => match.status === "live")
        : []);
      setLastUpdated(new Date());
    } catch (e) {
      console.warn("Could not poll live matches:", e);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchLiveMatches();
    const interval = setInterval(fetchLiveMatches, 4000); // Poll every 4 seconds for live action
    return () => clearInterval(interval);
  }, []);

  if (loading && liveMatches.length === 0) {
    return null;
  }

  if (liveMatches.length === 0) {
    return null;
  }

  return (
    <section className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 mb-10">
      <div className="rounded-3xl bg-slate-950 border-2 border-emerald-500/50 p-5 sm:p-7 shadow-2xl relative overflow-hidden">
        {/* Top Header Bar */}
        <div className="flex flex-wrap items-center justify-between gap-4 mb-6 border-b border-slate-800 pb-4">
          <div className="flex items-center gap-3">
            <span className="flex h-3.5 w-3.5 relative">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
              <span className="relative inline-flex rounded-full h-3.5 w-3.5 bg-emerald-500"></span>
            </span>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-xl sm:text-2xl font-black text-white tracking-tight uppercase">
                  Simultaneous Live Broadcast Center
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
              href="/scorer"
              className="px-3.5 py-1.5 rounded-xl text-xs font-bold bg-amber-500/10 text-amber-300 border border-amber-500/30 hover:bg-amber-500/20 transition-all flex items-center gap-1.5"
            >
              <span>⚖️</span>
              <span>Umpire Console</span>
            </Link>
          </div>
        </div>

        {/* Live Matches Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {liveMatches.map((m) => {
            const isCricket = m.sportId.toLowerCase().includes("cricket");
            return (
              <div
                key={m.id}
                className="rounded-2xl bg-slate-900 border border-slate-800 p-5 shadow-xl relative overflow-hidden hover:border-emerald-500/40 transition-all flex flex-col justify-between"
              >
                <div>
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
                    <span className="font-mono text-slate-400 text-[11px]">
                      {m.venueName} · Day {m.day}
                    </span>
                  </div>

                  <div className="flex items-center justify-between my-4 gap-2">
                    {/* Home Team */}
                    <div className="text-left flex-1 min-w-0">
                      <div className="text-base font-extrabold text-white truncate">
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
                      {m.liveState?.battingTeam === "home" && isCricket && (
                        <span className="text-[10px] font-bold text-emerald-400 uppercase tracking-wider">
                          🏏 Batting
                        </span>
                      )}
                    </div>

                    <div className="px-2.5 py-1 rounded-lg bg-slate-950 text-[11px] font-black text-slate-500 font-mono">
                      VS
                    </div>

                    {/* Away Team */}
                    <div className="text-right flex-1 min-w-0">
                      <div className="text-base font-extrabold text-white truncate">
                        {m.awayTeamName}
                      </div>
                      <div className="text-2xl sm:text-3xl font-black text-amber-400 font-mono mt-0.5">
                        {m.liveState?.awayScore ?? 0}
                      </div>
                      {m.liveState?.battingTeam === "away" && isCricket && (
                        <span className="text-[10px] font-bold text-emerald-400 uppercase tracking-wider">
                          🏏 Batting
                        </span>
                      )}
                    </div>
                  </div>

                  {m.liveState?.currentOver && (
                    <div className="text-xs text-center text-slate-400 font-mono mb-2">
                      Overs: <strong className="text-white">{m.liveState.currentOver}</strong>
                    </div>
                  )}

                  {m.liveState?.recentEvents && m.liveState.recentEvents.length > 0 && (
                    <div className="mt-2.5 p-2 rounded-xl bg-slate-950/80 border border-slate-800 text-xs text-emerald-300 flex items-center gap-2">
                      <span className="animate-pulse">⚡</span>
                      <span className="truncate">{m.liveState.recentEvents[0]}</span>
                    </div>
                  )}
                </div>

                {m.assignment?.umpireName && (
                  <div className="mt-3 pt-3 border-t border-slate-800/80 text-[11px] text-slate-400 flex items-center justify-between">
                    <span className="truncate">
                      Umpire: <strong className="text-slate-200">{m.assignment.umpireName}</strong>
                    </span>
                    <span className="text-slate-500 text-[10px] truncate ml-2">
                      {m.roundName}
                    </span>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
