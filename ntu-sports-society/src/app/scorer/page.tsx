"use client";

import React, { useEffect, useState, useMemo, useCallback, useRef } from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";

interface EnrichedMatch {
  id: string;
  sportId: string;
  sportName: string;
  sportColor: string;
  gender: string;
  roundName: string;
  homeTeamId?: string | null;
  homeTeamName: string;
  awayTeamId?: string | null;
  awayTeamName: string;
  venueName: string;
  day: number;
  startTimeFormatted: string;
  status: "scheduled" | "live" | "finished";
  winner?: string | null;
  loser?: string | null;
  score?: { home: number; away: number; note?: string } | null;
  assignment?: {
    umpireId: string;
    umpireName: string;
    umpireEmail?: string;
    task: string;
    rules: string;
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
    winner?: string | null;
    loser?: string | null;
    recentEvents?: string[];
    canUndo?: boolean;
  } | null;
}

export default function ScorerLiveConsole() {
  const router = useRouter();
  const [matches, setMatches] = useState<EnrichedMatch[]>([]);
  const [selectedMatchId, setSelectedMatchId] = useState<string>("");
  const [loading, setLoading] = useState(true);
  const [currentUser, setCurrentUser] = useState<{ email: string; role: string; name: string } | null>(null);

  // Live Score State for active match
  const [homeScore, setHomeScore] = useState(0);
  const [awayScore, setAwayScore] = useState(0);
  const [wickets, setWickets] = useState(0);
  const [balls, setBalls] = useState(0);
  const [battingTeam, setBattingTeam] = useState<"home" | "away">("home");
  const [scoreNote, setScoreNote] = useState("");
  const [status, setStatus] = useState<"scheduled" | "live" | "finished">("scheduled");
  const [events, setEvents] = useState<string[]>([]);
  const [customComment, setCustomComment] = useState("");
  const [syncing, setSyncing] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  // Cricket Rule Configuration
  const [maxOvers, setMaxOvers] = useState<number>(6); // standard 6 or 10 overs, max standard 20
  const [innings, setInnings] = useState<1 | 2>(1);
  const [firstInningsScore, setFirstInningsScore] = useState<{
    runs: number;
    wickets: number;
    team: "home" | "away";
  } | null>(null);

  // Timed Match Clock (for Football, etc.)
  const [matchSeconds, setMatchSeconds] = useState(1800); // 30 mins standard
  const [timerRunning, setTimerRunning] = useState(false);
  const timerRef = useRef<NodeJS.Timeout | null>(null);

  // Admin filter toggle (umpire NEVER gets to see other matches)
  const [adminViewAll, setAdminViewAll] = useState(false);

  // Match Conclusion / Winner Selection Modal
  const [showFinishModal, setShowFinishModal] = useState(false);
  const [selectedWinner, setSelectedWinner] = useState<"home" | "away" | "draw">("home");
  const [resultSummary, setResultSummary] = useState("");

  // Software Automatic Decision Notification
  const [softwareDecision, setSoftwareDecision] = useState<{
    winner: "home" | "away" | "draw";
    winnerName: string;
    loserName: string;
    reason: string;
  } | null>(null);

  // Auth Guard: Allow scorer or admin
  useEffect(() => {
    fetch("/api/auth/me")
      .then((r) => r.json())
      .then((res) => {
        if (!res.authenticated || !res.user) {
          router.replace("/auth/login?from=/scorer");
          return;
        }
        setCurrentUser(res.user);
      })
      .catch(() => {
        router.replace("/auth/login?from=/scorer");
      });
  }, [router]);

  // Load matches
  const fetchMatches = useCallback(async () => {
    try {
      const res = await fetch("/api/admin/matches?all=true");
      if (res.ok) {
        const data = await res.json();
        const list: EnrichedMatch[] = data.matches || [];
        setMatches(list);
      }
    } catch (err) {
      console.error("Failed to load scorer matches:", err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchMatches();
  }, [fetchMatches]);

  // Timer interval for timed sports
  useEffect(() => {
    if (timerRunning) {
      timerRef.current = setInterval(() => {
        setMatchSeconds((prev) => {
          if (prev <= 1) {
            setTimerRunning(false);
            return 0;
          }
          return prev - 1;
        });
      }, 1000);
    } else if (timerRef.current) {
      clearInterval(timerRef.current);
    }
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, [timerRunning]);

  // Strict role-based filtering: Umpires ONLY see matches assigned to them!
  const displayedMatches = useMemo(() => {
    if (!currentUser) return [];
    if (currentUser.role === "admin" && adminViewAll) return matches;

    const userEmail = currentUser.email?.toLowerCase().trim();
    const userName = currentUser.name?.toLowerCase().trim();

    return matches.filter((m) => {
      const mEmail = m.assignment?.umpireEmail?.toLowerCase().trim();
      const mName = m.assignment?.umpireName?.toLowerCase().trim();
      return (mEmail && mEmail === userEmail) || (mName && mName === userName);
    });
  }, [currentUser, adminViewAll, matches]);

  // Auto-select first available match for the umpire
  useEffect(() => {
    if (displayedMatches.length > 0 && !selectedMatchId) {
      setSelectedMatchId(displayedMatches[0].id);
    } else if (displayedMatches.length > 0 && !displayedMatches.some((m) => m.id === selectedMatchId)) {
      setSelectedMatchId(displayedMatches[0].id);
    }
  }, [displayedMatches, selectedMatchId]);

  const activeMatch = useMemo(() => {
    return matches.find((m) => m.id === selectedMatchId) || null;
  }, [matches, selectedMatchId]);

  // Check if current user is authorized to score this match
  const isAuthorized = useMemo(() => {
    if (!currentUser || !activeMatch) return false;
    if (currentUser.role === "admin") return true;

    const matchEmail = activeMatch.assignment?.umpireEmail?.toLowerCase().trim();
    const matchName = activeMatch.assignment?.umpireName?.toLowerCase().trim();
    const userEmail = currentUser.email?.toLowerCase().trim();
    const userName = currentUser.name?.toLowerCase().trim();

    const emailMatches = matchEmail && userEmail && matchEmail === userEmail;
    const nameMatches = matchName && userName && matchName === userName;
    return !!(emailMatches || nameMatches);
  }, [currentUser, activeMatch]);

  // Sync active match fields into local state when match changes
  useEffect(() => {
    if (activeMatch) {
      const live = activeMatch.liveState;
      setHomeScore(live?.homeScore ?? activeMatch.score?.home ?? 0);
      setAwayScore(live?.awayScore ?? activeMatch.score?.away ?? 0);
      setWickets(live?.wickets ?? 0);
      setBalls(live?.balls ?? 0);
      setScoreNote(live?.scoreNote ?? activeMatch.score?.note ?? "");
      setStatus((live?.status as "scheduled" | "live" | "finished") || activeMatch.status || "scheduled");
      setEvents(live?.recentEvents || []);
      setBattingTeam((live?.battingTeam as "home" | "away") || "home");

      if ((live?.homeScore ?? 0) > (live?.awayScore ?? 0)) {
        setSelectedWinner("home");
      } else if ((live?.awayScore ?? 0) > (live?.homeScore ?? 0)) {
        setSelectedWinner("away");
      }
    }
  }, [activeMatch]);

  // Accurate over representation: e.g. 0.0, 0.1, ... 0.5, 1.0!
  const oversFormatted = useMemo(() => {
    const ov = Math.floor(balls / 6);
    const bl = balls % 6;
    return `${ov}.${bl}`;
  }, [balls]);

  const isCricket = activeMatch?.sportId.toLowerCase().includes("cricket");

  // Push score updates to server and live broadcast
  const pushScoreUpdate = async (
    newStatus = status,
    newHome = homeScore,
    newAway = awayScore,
    newWickets = wickets,
    newBalls = balls,
    newEvents = events,
    newNote = scoreNote,
    winner?: string | null,
    loser?: string | null
  ) => {
    if (!activeMatch) return;
    setSyncing(true);

    try {
      const res = await fetch("/api/scorer/score", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          matchId: activeMatch.id,
          status: newStatus,
          homeScore: newHome,
          awayScore: newAway,
          wickets: newWickets,
          balls: newBalls,
          currentOver: `${Math.floor(newBalls / 6)}.${newBalls % 6}`,
          battingTeam,
          winner,
          loser,
          recentEvents: newEvents.slice(0, 10),
          scoreNote: newNote,
        }),
      });

      if (res.ok) {
        setToast("Official score synced & broadcasted live across NTU portal!");
        setTimeout(() => setToast(null), 2500);
        await fetchMatches();
      }
    } catch {
      alert("Failed to broadcast score.");
    } finally {
      setSyncing(false);
    }
  };

  const undoLastAction = async () => {
    if (!activeMatch) return;
    setSyncing(true);
    try {
      const response = await fetch("/api/scorer/undo", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ matchId: activeMatch.id }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Could not undo the latest score action.");
      setToast("Last scoring action and any dependent results were reversed.");
      setTimeout(() => setToast(null), 3000);
      await fetchMatches();
    } catch (error: unknown) {
      setToast(error instanceof Error ? error.message : "Could not undo the latest score action.");
      setTimeout(() => setToast(null), 4000);
    } finally {
      setSyncing(false);
    }
  };

  // Check Software Winner/Loser Rules for Cricket
  const evaluateCricketRules = useCallback((
    curHome: number,
    curAway: number,
    curWickets: number,
    curBalls: number,
    curInnings: 1 | 2,
    curBatting: "home" | "away"
  ) => {
    if (!activeMatch) return;
    const maxBallsAllowed = maxOvers * 6;

    // Innings 1 Completion Check
    if (curInnings === 1) {
      if (curBalls >= maxBallsAllowed || curWickets >= 10) {
        const firstRuns = curBatting === "home" ? curHome : curAway;
        setFirstInningsScore({ runs: firstRuns, wickets: curWickets, team: curBatting });
        setToast(`Innings 1 Finished! ${curBatting === "home" ? activeMatch.homeTeamName : activeMatch.awayTeamName} scored ${firstRuns}/${curWickets}. Target is ${firstRuns + 1}.`);
      }
    }

    // Innings 2 Chasing & Software Decision
    if (curInnings === 2 && firstInningsScore) {
      const target = firstInningsScore.runs + 1;
      const chasingRuns = curBatting === "home" ? curHome : curAway;
      const chasingTeamName = curBatting === "home" ? activeMatch.homeTeamName : activeMatch.awayTeamName;
      const defendingTeamName = curBatting === "home" ? activeMatch.awayTeamName : activeMatch.homeTeamName;

      // 1. Chasing team reaches target -> Chasing team WINS!
      if (chasingRuns >= target) {
        const wicketsLeft = 10 - curWickets;
        const winReason = `${chasingTeamName} won by ${wicketsLeft} wicket${wicketsLeft > 1 ? "s" : ""} (Target: ${target} achieved in ${Math.floor(curBalls / 6)}.${curBalls % 6} overs)`;
        setSoftwareDecision({
          winner: curBatting,
          winnerName: chasingTeamName,
          loserName: defendingTeamName,
          reason: winReason,
        });
        setSelectedWinner(curBatting);
        setResultSummary(winReason);
      }
      // 2. Chasing overs exhausted or all out
      else if (curBalls >= maxBallsAllowed || curWickets >= 10) {
        if (chasingRuns < firstInningsScore.runs) {
          const runDiff = firstInningsScore.runs - chasingRuns;
          const winReason = `${defendingTeamName} won by ${runDiff} run${runDiff > 1 ? "s" : ""}!`;
          const defendingSide = curBatting === "home" ? "away" : "home";
          setSoftwareDecision({
            winner: defendingSide,
            winnerName: defendingTeamName,
            loserName: chasingTeamName,
            reason: winReason,
          });
          setSelectedWinner(defendingSide);
          setResultSummary(winReason);
        } else if (chasingRuns === firstInningsScore.runs) {
          const drawReason = `Scores Level (${chasingRuns} - ${firstInningsScore.runs})! Match Tied!`;
          setSoftwareDecision({
            winner: "draw",
            winnerName: "TIE",
            loserName: "TIE",
            reason: drawReason,
          });
          setSelectedWinner("draw");
          setResultSummary(drawReason);
        }
      }
    }
  }, [activeMatch, maxOvers, firstInningsScore]);

  // Cricket quick ball scoring
  const addRuns = (r: number) => {
    const isHome = battingTeam === "home";
    const nextHome = isHome ? homeScore + r : homeScore;
    const nextAway = !isHome ? awayScore + r : awayScore;
    const nextBalls = balls + 1;
    const overText = `${Math.floor(nextBalls / 6)}.${nextBalls % 6}`;
    const desc = `${r === 0 ? "Dot ball" : `${r} run${r > 1 ? "s" : ""}`} (Over ${overText})`;
    const nextEvents = [desc, ...events];

    setHomeScore(nextHome);
    setAwayScore(nextAway);
    setBalls(nextBalls);
    setEvents(nextEvents);
    pushScoreUpdate("live", nextHome, nextAway, wickets, nextBalls, nextEvents);

    evaluateCricketRules(nextHome, nextAway, wickets, nextBalls, innings, battingTeam);
  };

  const addWicket = () => {
    const nextWickets = wickets + 1;
    const nextBalls = balls + 1;
    const overText = `${Math.floor(nextBalls / 6)}.${nextBalls % 6}`;
    const desc = `OUT! Wicket fallen! (Over ${overText})`;
    const nextEvents = [desc, ...events];

    setWickets(nextWickets);
    setBalls(nextBalls);
    setEvents(nextEvents);
    pushScoreUpdate("live", homeScore, awayScore, nextWickets, nextBalls, nextEvents);

    evaluateCricketRules(homeScore, awayScore, nextWickets, nextBalls, innings, battingTeam);
  };

  const addExtra = (type: "Wide" | "No-Ball") => {
    const isHome = battingTeam === "home";
    const nextHome = isHome ? homeScore + 1 : homeScore;
    const nextAway = !isHome ? awayScore + 1 : awayScore;
    const desc = `${type} (+1 run, extra)`;
    const nextEvents = [desc, ...events];

    setHomeScore(nextHome);
    setAwayScore(nextAway);
    setEvents(nextEvents);
    // Extra does NOT increment legal balls!
    pushScoreUpdate("live", nextHome, nextAway, wickets, balls, nextEvents);

    evaluateCricketRules(nextHome, nextAway, wickets, balls, innings, battingTeam);
  };

  // Switch Innings
  const handleSwitchInnings = () => {
    const firstScore = battingTeam === "home" ? homeScore : awayScore;
    setFirstInningsScore({
      runs: firstScore,
      wickets,
      team: battingTeam,
    });
    setInnings(2);
    setBattingTeam(battingTeam === "home" ? "away" : "home");
    setBalls(0);
    setWickets(0);
    const desc = `Innings 1 Ended. Target set: ${firstScore + 1} runs. Innings 2 begins!`;
    const nextEvents = [desc, ...events];
    setEvents(nextEvents);
    pushScoreUpdate("live", homeScore, awayScore, 0, 0, nextEvents, desc);
  };

  // Non-cricket sports (Football, Basketball, Badminton, etc.)
  const addGoal = (team: "home" | "away") => {
    const nextHome = team === "home" ? homeScore + 1 : homeScore;
    const nextAway = team === "away" ? awayScore + 1 : awayScore;
    const teamName = team === "home" ? activeMatch?.homeTeamName : activeMatch?.awayTeamName;
    const desc = `POINT / GOAL scored by ${teamName}! (Current: ${nextHome} - ${nextAway})`;
    const nextEvents = [desc, ...events];

    setHomeScore(nextHome);
    setAwayScore(nextAway);
    setEvents(nextEvents);
    pushScoreUpdate("live", nextHome, nextAway, wickets, balls, nextEvents);
  };

  const toggleStatus = (nextStat: "scheduled" | "live") => {
    setStatus(nextStat);
    const desc = `Match marked as ${nextStat.toUpperCase()}`;
    const nextEvents = [desc, ...events];
    setEvents(nextEvents);
    if (nextStat === "live") {
      setTimerRunning(true);
    } else {
      setTimerRunning(false);
    }
    pushScoreUpdate(nextStat, homeScore, awayScore, wickets, balls, nextEvents);
  };

  // Conclude Match & Advance Bracket
  const handleFinishMatch = async () => {
    if (!activeMatch) return;

    let winnerId: string | null = null;
    let loserId: string | null = null;
    let winnerName = "";

    if (selectedWinner === "home") {
      winnerId = activeMatch.homeTeamId || activeMatch.homeTeamName;
      loserId = activeMatch.awayTeamId || activeMatch.awayTeamName;
      winnerName = activeMatch.homeTeamName;
    } else if (selectedWinner === "away") {
      winnerId = activeMatch.awayTeamId || activeMatch.awayTeamName;
      loserId = activeMatch.homeTeamId || activeMatch.homeTeamName;
      winnerName = activeMatch.awayTeamName;
    }

    const note = resultSummary.trim() || (winnerName ? `${winnerName} won the match!` : "Match ended in a draw.");
    const finishDesc = `🏆 FINAL RESULT: ${note} (Score: ${homeScore} - ${awayScore})`;
    const nextEvents = [finishDesc, ...events];

    setStatus("finished");
    setTimerRunning(false);
    setScoreNote(note);
    setEvents(nextEvents);
    setShowFinishModal(false);
    setSoftwareDecision(null);

    await pushScoreUpdate(
      "finished",
      homeScore,
      awayScore,
      wickets,
      balls,
      nextEvents,
      note,
      winnerId,
      loserId
    );
  };

  const addCommentary = () => {
    if (!customComment.trim()) return;
    const desc = customComment.trim();
    const nextEvents = [desc, ...events];
    setEvents(nextEvents);
    setCustomComment("");
    pushScoreUpdate(status, homeScore, awayScore, wickets, balls, nextEvents);
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-950 text-white">
        <div className="flex flex-col items-center gap-3">
          <div className="w-10 h-10 border-4 border-emerald-400 border-t-transparent rounded-full animate-spin" />
          <p className="text-slate-300 font-medium">Opening Certified Umpire Panel...</p>
        </div>
      </div>
    );
  }

  // Format Timer mm:ss
  const timerMins = Math.floor(matchSeconds / 60);
  const timerSecs = matchSeconds % 60;
  const timeFormatted = `${String(timerMins).padStart(2, "0")}:${String(timerSecs).padStart(2, "0")}`;

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 pb-20">
      {/* Top Header */}
      <div className="border-b border-slate-800 bg-slate-900/90 backdrop-blur-md sticky top-0 z-30">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-4 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <Image
              src="/Images/DCS Sports society Logo.jpg"
              alt="DCS Sports Society"
              width={42}
              height={42}
              className="rounded-xl object-cover ring-2 ring-emerald-500/40"
            />
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-lg font-bold text-white tracking-tight">DCS Sports Gala</h1>
                <span className="px-2 py-0.5 text-xs font-bold rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
                  UMPIRE & SCORER PANEL
                </span>
              </div>
              <p className="text-xs text-slate-400">
                Official: <strong className="text-amber-300">{currentUser?.name || "Certified Official"}</strong> ({currentUser?.email}) · Role: <span className="uppercase text-emerald-400 font-bold">{currentUser?.role}</span>
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            {currentUser?.role === "admin" && (
              <Link
                href="/admin"
                className="px-3.5 py-2 rounded-xl text-xs font-bold bg-amber-500/20 text-amber-300 border border-amber-500/40 hover:bg-amber-500/30 transition-all"
              >
                ⚙️ Admin Overview
              </Link>
            )}
            <Link
              href="/"
              className="px-3.5 py-2 rounded-xl text-xs font-bold bg-slate-800 text-slate-300 border border-slate-700 hover:bg-slate-700 transition-all"
            >
              Public Portal
            </Link>
          </div>
        </div>
      </div>

      <main className="max-w-7xl mx-auto px-4 sm:px-6 py-8">
        {/* Toast */}
        {toast && (
          <div className="mb-6 p-4 rounded-2xl bg-emerald-950/90 border border-emerald-500/50 text-emerald-200 text-sm flex items-center justify-between shadow-2xl">
            <div className="flex items-center gap-2">
              <span className="text-lg">✓</span>
              <span>{toast}</span>
            </div>
            <button onClick={() => setToast(null)} className="text-emerald-400 hover:text-white">✕</button>
          </div>
        )}

        {/* Software Winner Automatic Decision Banner */}
        {softwareDecision && (
          <div className="mb-6 p-5 rounded-2xl bg-gradient-to-r from-amber-500/20 via-emerald-500/20 to-amber-500/20 border-2 border-amber-400/70 shadow-2xl animate-pulse">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <span className="text-3xl">⚖️</span>
                <div>
                  <span className="text-xs font-black uppercase tracking-wider text-amber-400">
                    AUTOMATIC SOFTWARE DECISION
                  </span>
                  <h3 className="text-lg font-black text-white">
                    {softwareDecision.reason}
                  </h3>
                  <p className="text-xs text-slate-300">
                    Calculated by tournament scoring rules. Click below to record official winner & advance bracket.
                  </p>
                </div>
              </div>
              <button
                onClick={handleFinishMatch}
                className="px-6 py-3 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-black text-sm shadow-xl active:scale-95 transition"
              >
                Confirm Software Decision & Conclude Match
              </button>
            </div>
          </div>
        )}

        {/* If Umpire has no assigned matches */}
        {displayedMatches.length === 0 ? (
          <div className="p-12 text-center bg-slate-900/90 border border-slate-800 rounded-3xl max-w-xl mx-auto shadow-2xl space-y-4">
            <div className="w-16 h-16 rounded-2xl bg-slate-800 text-3xl flex items-center justify-center mx-auto shadow-inner">
              🛡️
            </div>
            <h2 className="text-xl font-black text-white">No Match Currently Assigned</h2>
            <p className="text-sm text-slate-400 leading-relaxed">
              You are signed in as official <strong className="text-amber-300">{currentUser?.name}</strong> (<span className="text-slate-300">{currentUser?.email}</span>).
              The DCS Sports Society Admin has not assigned an active match to your umpire ID yet.
            </p>
            <p className="text-xs text-slate-500">
              As soon as the Head Admin assigns you to officiate a fixture in the Admin Panel, your live court scoring console will appear here instantly.
            </p>
            {currentUser?.role === "admin" && (
              <button
                onClick={() => setAdminViewAll(true)}
                className="mt-4 px-4 py-2 rounded-xl bg-amber-500 text-slate-950 font-bold text-xs"
              >
                Admin Override: View All Tournament Matches
              </button>
            )}
          </div>
        ) : (
          <div className="space-y-6">
            {/* Fixture Selector (Only for assigned matches) */}
            <div className="bg-slate-900/70 p-4 rounded-3xl border border-slate-800 flex flex-wrap items-center justify-between gap-4">
              <div>
                <span className="text-xs font-bold uppercase tracking-wider text-slate-400 block mb-1">
                  Your Officiating Fixtures ({displayedMatches.length})
                </span>
                <div className="flex gap-2 overflow-x-auto pb-1 scrollbar-none">
                  {displayedMatches.map((m) => {
                    const isSelected = m.id === selectedMatchId;
                    return (
                      <button
                        key={m.id}
                        onClick={() => setSelectedMatchId(m.id)}
                        className={`px-4 py-2.5 rounded-2xl border text-xs font-bold transition-all text-left flex items-center gap-2 ${isSelected
                          ? "bg-slate-800 border-emerald-400 ring-2 ring-emerald-400/40 text-white shadow-lg"
                          : "bg-slate-950 border-slate-800 text-slate-400 hover:text-white"
                          }`}
                      >
                        <span className="w-2 h-2 rounded-full" style={{ backgroundColor: m.sportColor || "#1A6FBF" }} />
                        <span>{m.sportName}:</span>
                        <span>{m.homeTeamName} vs {m.awayTeamName}</span>
                        {m.status === "live" && <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-ping" />}
                      </button>
                    );
                  })}
                </div>
              </div>

              {currentUser?.role === "admin" && (
                <button
                  onClick={() => setAdminViewAll(!adminViewAll)}
                  className="px-3.5 py-1.5 rounded-xl border border-slate-700 bg-slate-800 text-xs font-bold text-slate-300"
                >
                  {adminViewAll ? "Show Only My Fixtures" : "Admin: View All Tournament Matches"}
                </button>
              )}
            </div>

            {/* Selected Match Main Scoring Area */}
            {activeMatch && (
              <div className="space-y-6">
                {/* Main Scoreboard Display Card */}
                <div className="bg-slate-900 border border-slate-800 rounded-3xl p-6 sm:p-8 shadow-2xl relative overflow-hidden">
                  <div className="flex flex-wrap items-center justify-between gap-4 mb-6 border-b border-slate-800/80 pb-4">
                    <div>
                      <div className="flex items-center gap-2">
                        <span
                          className="px-3 py-1 rounded-xl text-xs font-black uppercase tracking-wider text-white shadow-sm"
                          style={{ backgroundColor: activeMatch.sportColor || "#1A6FBF" }}
                        >
                          {activeMatch.sportName}
                        </span>
                        <span className="text-xs text-slate-400 font-mono">
                          {activeMatch.roundName} · {activeMatch.gender.toUpperCase()} · Day {activeMatch.day} ({activeMatch.startTimeFormatted})
                        </span>
                      </div>
                      <h2 className="text-sm text-slate-300 font-medium mt-1">
                        Venue: <strong className="text-white">{activeMatch.venueName}</strong>
                      </h2>
                    </div>

                    {/* Status Toggle & Finish Action */}
                    <div className="flex items-center gap-2">
                      <button
                        onClick={() => toggleStatus("scheduled")}
                        className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all ${status === "scheduled"
                          ? "bg-sky-500 text-slate-950 font-black"
                          : "bg-slate-800 text-slate-400 hover:text-white"
                          }`}
                      >
                        Scheduled
                      </button>
                      <button
                        onClick={() => toggleStatus("live")}
                        className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 ${status === "live"
                          ? "bg-emerald-500 text-slate-950 ring-2 ring-emerald-400/50 shadow-lg shadow-emerald-500/20 font-black"
                          : "bg-slate-800 text-slate-400 hover:text-white"
                          }`}
                      >
                        <span className="w-2 h-2 rounded-full bg-emerald-400 animate-ping" />
                        Mark LIVE
                      </button>
                      <button
                        onClick={() => setShowFinishModal(true)}
                        className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 ${status === "finished"
                          ? "bg-amber-400 text-slate-950 font-black ring-2 ring-amber-400/50"
                          : "bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold"
                          }`}
                      >
                        <span>🏆</span>
                        <span>Conclude Match</span>
                      </button>
                    </div>
                  </div>

                  {/* Finished Match Winner Banner if already concluded */}
                  {status === "finished" && (activeMatch.winner || activeMatch.liveState?.winner) && (
                    <div className="mb-6 p-5 rounded-2xl bg-gradient-to-r from-amber-500/20 via-emerald-500/20 to-amber-500/20 border border-amber-400/50 text-center">
                      <span className="text-xs uppercase font-extrabold tracking-widest text-amber-300 block mb-1">
                        🏆 OFFICIAL MATCH COMPLETED & VERIFIED
                      </span>
                      <div className="text-2xl font-black text-white">
                        Winner: <span className="text-amber-300">{activeMatch.liveState?.winner || activeMatch.winner}</span>
                      </div>
                      {scoreNote && <p className="text-xs text-slate-300 mt-1 italic">&quot;{scoreNote}&quot;</p>}
                    </div>
                  )}

                  {/* Overs & Target Notification Bar for Cricket */}
                  {isCricket && (
                    <div className="mb-6 p-4 rounded-2xl bg-slate-950 border border-slate-800 flex flex-wrap items-center justify-between gap-4">
                      <div className="flex items-center gap-3">
                        <span className="text-xs font-bold uppercase tracking-wider text-slate-400">
                          Match Overs:
                        </span>
                        <select
                          value={maxOvers}
                          onChange={(e) => setMaxOvers(Number(e.target.value))}
                          disabled={!isAuthorized || status === "finished"}
                          className="h-9 px-3 bg-slate-900 border border-slate-700 rounded-xl text-xs font-bold text-amber-300 focus:outline-none"
                        >
                          <option value={5}>5 Overs Limit</option>
                          <option value={6}>6 Overs (Standard)</option>
                          <option value={8}>8 Overs Limit</option>
                          <option value={10}>10 Overs (Standard Gala)</option>
                          <option value={12}>12 Overs Limit</option>
                          <option value={15}>15 Overs Limit</option>
                          <option value={20}>20 Overs (T20 Maximum)</option>
                        </select>
                        <span className="text-xs text-slate-400 font-mono">
                          (Max standard limit enforced)
                        </span>
                      </div>

                      <div className="flex items-center gap-3">
                        <span className="text-xs font-bold text-emerald-400 uppercase">
                          Innings {innings} of 2
                        </span>
                        {innings === 2 && firstInningsScore && (
                          <span className="px-3 py-1 rounded-xl bg-amber-500/20 text-amber-300 text-xs font-extrabold border border-amber-500/40 font-mono">
                            Target: {firstInningsScore.runs + 1} runs (Need {Math.max(0, firstInningsScore.runs + 1 - (battingTeam === "home" ? homeScore : awayScore))} from {Math.max(0, maxOvers * 6 - balls)} balls)
                          </span>
                        )}
                      </div>
                    </div>
                  )}

                  {/* Timed Match Clock for Football & Court Sports */}
                  {!isCricket && (
                    <div className="mb-6 p-4 rounded-2xl bg-slate-950 border border-slate-800 flex flex-wrap items-center justify-between gap-4">
                      <div className="flex items-center gap-3">
                        <span className="text-xs font-bold uppercase tracking-wider text-slate-400">
                          Standard Duration:
                        </span>
                        <span className="text-xs text-slate-300 font-mono">30 Mins (Two 15m Halves)</span>
                      </div>
                      <div className="flex items-center gap-3">
                        <span className="text-2xl font-black font-mono text-emerald-400">
                          ⏱️ {timeFormatted}
                        </span>
                        <button
                          onClick={() => setTimerRunning(!timerRunning)}
                          className={`px-3 py-1 rounded-xl text-xs font-bold transition ${timerRunning ? "bg-amber-500 text-slate-950" : "bg-emerald-600 text-white"}`}
                        >
                          {timerRunning ? "Pause" : "Start Clock"}
                        </button>
                        <button
                          onClick={() => { setTimerRunning(false); setMatchSeconds(1800); }}
                          className="px-2.5 py-1 rounded-xl text-xs bg-slate-800 text-slate-400 hover:text-white"
                        >
                          Reset
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Score Display Columns */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 items-center text-center">
                    {/* Home Team */}
                    <div
                      onClick={() => setBattingTeam("home")}
                      className={`p-6 rounded-2xl border transition-all cursor-pointer ${battingTeam === "home"
                        ? "bg-slate-800/90 border-amber-400 ring-2 ring-amber-400/40 shadow-xl"
                        : "bg-slate-950/60 border-slate-800 hover:border-slate-700"
                        }`}
                    >
                      <div className="text-xs uppercase font-bold tracking-wider text-slate-400 mb-1">
                        Home Team {battingTeam === "home" && <span className="text-amber-400 font-black">★ Currently Active</span>}
                      </div>
                      <h2 className="text-2xl font-black text-white">{activeMatch.homeTeamName}</h2>
                      <div className="text-5xl font-black text-amber-300 mt-3 font-mono">
                        {homeScore}
                        {isCricket && battingTeam === "home" && (
                          <span className="text-2xl text-slate-400">/{wickets}</span>
                        )}
                      </div>
                      {isCricket && battingTeam === "home" && (
                        <div className="text-xs text-slate-400 mt-2 font-mono">
                          Overs: <strong className="text-white">{oversFormatted}</strong> / {maxOvers}.0
                        </div>
                      )}
                    </div>

                    {/* Away Team */}
                    <div
                      onClick={() => setBattingTeam("away")}
                      className={`p-6 rounded-2xl border transition-all cursor-pointer ${battingTeam === "away"
                        ? "bg-slate-800/90 border-amber-400 ring-2 ring-amber-400/40 shadow-xl"
                        : "bg-slate-950/60 border-slate-800 hover:border-slate-700"
                        }`}
                    >
                      <div className="text-xs uppercase font-bold tracking-wider text-slate-400 mb-1">
                        Away Team {battingTeam === "away" && <span className="text-amber-400 font-black">★ Currently Active</span>}
                      </div>
                      <h2 className="text-2xl font-black text-white">{activeMatch.awayTeamName}</h2>
                      <div className="text-5xl font-black text-amber-300 mt-3 font-mono">
                        {awayScore}
                        {isCricket && battingTeam === "away" && (
                          <span className="text-2xl text-slate-400">/{wickets}</span>
                        )}
                      </div>
                      {isCricket && battingTeam === "away" && (
                        <div className="text-xs text-slate-400 mt-2 font-mono">
                          Overs: <strong className="text-white">{oversFormatted}</strong> / {maxOvers}.0
                        </div>
                      )}
                    </div>
                  </div>

                  {activeMatch.assignment?.rules && (
                    <div className="mt-6 p-3.5 bg-slate-950/80 rounded-2xl border border-slate-800 text-xs text-slate-300">
                      <span className="text-amber-400 font-bold block mb-0.5">Admin Match Directives:</span>
                      {activeMatch.assignment.rules}
                    </div>
                  )}
                </div>

                {/* Quick Scoring Control Pad */}
                <div className="bg-slate-900/80 border border-slate-800 rounded-3xl p-6 shadow-xl">
                  <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
                    <h3 className="text-sm font-bold uppercase tracking-wider text-slate-400 flex items-center gap-2">
                      <span>⚡</span> Match Scoring Action Pad ({battingTeam === "home" ? activeMatch.homeTeamName : activeMatch.awayTeamName} Active)
                    </h3>
                    {isAuthorized ? (
                      <span className="px-3 py-1 rounded-full text-xs font-bold bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 flex items-center gap-1.5">
                        <span className="w-2 h-2 rounded-full bg-emerald-400" />
                        Authorized Match Official
                      </span>
                    ) : (
                      <span className="px-3 py-1 rounded-full text-xs font-bold bg-amber-500/20 text-amber-300 border border-amber-500/30 flex items-center gap-1.5">
                        <span>🔒</span> Official Scorer View
                      </span>
                    )}
                    {activeMatch.liveState?.canUndo && (
                      <button
                        type="button"
                        onClick={undoLastAction}
                        disabled={!isAuthorized || syncing}
                        className="rounded-full border border-amber-500/40 bg-amber-500/10 px-3 py-1 text-xs font-bold text-amber-300 disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        Undo last action
                      </button>
                    )}
                  </div>

                  {isCricket ? (
                    <div className={`space-y-4 ${!isAuthorized || status === "finished" ? "opacity-50 pointer-events-none" : ""}`}>
                      <div>
                        <p className="text-xs text-slate-400 mb-2 font-semibold">
                          Ball / Run Entry (Accurate 6-Ball Legal Overs):
                        </p>
                        <div className="grid grid-cols-4 sm:grid-cols-7 gap-2">
                          <button
                            onClick={() => addRuns(0)}
                            className="py-3.5 bg-slate-800 hover:bg-slate-700 rounded-xl font-bold text-slate-200 text-sm active:scale-95 transition-all shadow-md"
                          >
                            Dot (0)
                          </button>
                          <button
                            onClick={() => addRuns(1)}
                            className="py-3.5 bg-sky-950 hover:bg-sky-900 border border-sky-800 text-sky-200 rounded-xl font-bold text-sm active:scale-95 transition-all shadow-md"
                          >
                            +1 Run
                          </button>
                          <button
                            onClick={() => addRuns(2)}
                            className="py-3.5 bg-sky-950 hover:bg-sky-900 border border-sky-800 text-sky-200 rounded-xl font-bold text-sm active:scale-95 transition-all shadow-md"
                          >
                            +2 Runs
                          </button>
                          <button
                            onClick={() => addRuns(3)}
                            className="py-3.5 bg-sky-950 hover:bg-sky-900 border border-sky-800 text-sky-200 rounded-xl font-bold text-sm active:scale-95 transition-all shadow-md"
                          >
                            +3 Runs
                          </button>
                          <button
                            onClick={() => addRuns(4)}
                            className="py-3.5 bg-amber-500 hover:bg-amber-400 text-slate-950 rounded-xl font-black text-sm active:scale-95 transition-all shadow-lg shadow-amber-500/20"
                          >
                            FOUR (4)
                          </button>
                          <button
                            onClick={() => addRuns(6)}
                            className="py-3.5 bg-emerald-500 hover:bg-emerald-400 text-slate-950 rounded-xl font-black text-sm active:scale-95 transition-all shadow-lg shadow-emerald-500/20"
                          >
                            SIX (6)
                          </button>
                          <button
                            onClick={addWicket}
                            className="py-3.5 bg-red-600 hover:bg-red-500 text-white rounded-xl font-black text-sm active:scale-95 transition-all shadow-lg shadow-red-600/20"
                          >
                            WICKET!
                          </button>
                        </div>
                      </div>

                      {/* Extras buttons */}
                      <div className="flex flex-wrap gap-2 pt-2 border-t border-slate-800">
                        <button
                          onClick={() => addExtra("Wide")}
                          className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-xl text-xs font-semibold"
                        >
                          +1 Wide (Extra)
                        </button>
                        <button
                          onClick={() => addExtra("No-Ball")}
                          className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-xl text-xs font-semibold"
                        >
                          +1 No-Ball (Extra)
                        </button>
                        <button
                          onClick={handleSwitchInnings}
                          className="px-4 py-2 bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold rounded-xl text-xs ml-auto shadow-md"
                        >
                          End Innings 1 & Switch ➔
                        </button>
                      </div>
                    </div>
                  ) : (
                    /* Non-cricket sports (Football, Badminton, Basketball) */
                    <div className={`grid grid-cols-2 gap-4 ${!isAuthorized || status === "finished" ? "opacity-50 pointer-events-none" : ""}`}>
                      <button
                        onClick={() => addGoal("home")}
                        className="py-4 bg-emerald-600 hover:bg-emerald-500 text-white rounded-2xl font-bold text-base shadow-lg transition-all active:scale-95"
                      >
                        +1 Point / Goal ({activeMatch.homeTeamName})
                      </button>
                      <button
                        onClick={() => addGoal("away")}
                        className="py-4 bg-emerald-600 hover:bg-emerald-500 text-white rounded-2xl font-bold text-base shadow-lg transition-all active:scale-95"
                      >
                        +1 Point / Goal ({activeMatch.awayTeamName})
                      </button>
                    </div>
                  )}
                </div>

                {/* Commentary & Event Feed */}
                <div className="bg-slate-900/80 border border-slate-800 rounded-3xl p-6 shadow-xl">
                  <h3 className="text-sm font-bold uppercase tracking-wider text-slate-400 mb-3">
                    Ball-by-Ball Live Broadcasting Feed
                  </h3>

                  <div className="flex gap-2 mb-4">
                    <input
                      type="text"
                      placeholder="Type match commentary / umpire decision (e.g. Brilliant boundary stroke!)..."
                      value={customComment}
                      onChange={(e) => setCustomComment(e.target.value)}
                      className="flex-1 px-3.5 py-2.5 bg-slate-950 border border-slate-700 rounded-xl text-sm text-white focus:outline-none focus:border-emerald-400"
                    />
                    <button
                      onClick={addCommentary}
                      className="px-5 py-2.5 bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold rounded-xl text-sm"
                    >
                      Broadcast
                    </button>
                  </div>

                  <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
                    {events.length === 0 ? (
                      <p className="text-xs text-slate-500 italic">No events broadcasted yet for this match.</p>
                    ) : (
                      events.map((ev, i) => (
                        <div
                          key={i}
                          className="p-3 bg-slate-950/80 border border-slate-800 rounded-xl text-xs flex items-center justify-between"
                        >
                          <span className="text-slate-200">{ev}</span>
                          <span className="text-[10px] text-slate-500 font-mono">Event #{events.length - i}</span>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              </div>
            )}
          </div>
        )}
      </main>

      {/* Match Conclusion / Declare Winner Modal */}
      {showFinishModal && activeMatch && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4">
          <div className="bg-slate-900 border border-slate-800 rounded-3xl max-w-md w-full p-6 shadow-2xl relative">
            <h2 className="text-lg font-black text-white mb-1 flex items-center gap-2">
              <span>🏆</span> Conclude Match & Declare Winner
            </h2>
            <p className="text-xs text-slate-400 mb-5">
              {activeMatch.sportName} · {activeMatch.homeTeamName} vs {activeMatch.awayTeamName}
            </p>

            <div className="space-y-4">
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-300 mb-2">
                  Select Match Winner
                </label>
                <div className="space-y-2">
                  <label
                    onClick={() => setSelectedWinner("home")}
                    className={`flex items-center justify-between p-3.5 rounded-xl border cursor-pointer transition-all ${selectedWinner === "home"
                      ? "bg-amber-500/10 border-amber-400 text-white"
                      : "bg-slate-950 border-slate-800 text-slate-300"
                      }`}
                  >
                    <span className="font-bold text-sm">
                      {activeMatch.homeTeamName} (Home)
                    </span>
                    <span className="font-mono text-amber-400 font-extrabold">{homeScore} pts</span>
                  </label>

                  <label
                    onClick={() => setSelectedWinner("away")}
                    className={`flex items-center justify-between p-3.5 rounded-xl border cursor-pointer transition-all ${selectedWinner === "away"
                      ? "bg-amber-500/10 border-amber-400 text-white"
                      : "bg-slate-950 border-slate-800 text-slate-300"
                      }`}
                  >
                    <span className="font-bold text-sm">
                      {activeMatch.awayTeamName} (Away)
                    </span>
                    <span className="font-mono text-amber-400 font-extrabold">{awayScore} pts</span>
                  </label>

                  <label
                    onClick={() => setSelectedWinner("draw")}
                    className={`flex items-center justify-between p-3.5 rounded-xl border cursor-pointer transition-all ${selectedWinner === "draw"
                      ? "bg-sky-500/10 border-sky-400 text-white"
                      : "bg-slate-950 border-slate-800 text-slate-300"
                      }`}
                  >
                    <span className="font-semibold text-sm">Draw / Tie</span>
                    <span className="text-xs text-slate-500">Equal points / time expired</span>
                  </label>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-300 mb-1.5">
                  Result Summary Note
                </label>
                <input
                  type="text"
                  placeholder="e.g. BSCS 5A won by 4 wickets / 2-1 full time"
                  value={resultSummary}
                  onChange={(e) => setResultSummary(e.target.value)}
                  className="w-full px-3.5 py-2.5 bg-slate-950 border border-slate-700 rounded-xl text-sm text-white focus:outline-none focus:border-amber-400"
                />
              </div>
            </div>

            <div className="flex items-center justify-end gap-3 mt-6">
              <button
                onClick={() => setShowFinishModal(false)}
                className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-400 hover:text-white bg-slate-800"
              >
                Cancel
              </button>
              <button
                onClick={handleFinishMatch}
                disabled={syncing}
                className="px-5 py-2.5 rounded-xl text-xs font-bold bg-amber-500 hover:bg-amber-400 text-slate-950 shadow-lg disabled:opacity-50"
              >
                {syncing ? "Broadcasting..." : "Publish Result & Advance Winner"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
