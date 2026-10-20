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
    maxOvers?: number;
    innings?: 1 | 2;
    firstInningsScore?: { runs: number; wickets: number; team: "home" | "away" } | null;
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

  // Active match true state ref - immune to closure lag & rapid clicks
  const stateRef = useRef({
    matchId: "",
    homeScore: 0,
    awayScore: 0,
    wickets: 0,
    balls: 0,
    status: "scheduled" as "scheduled" | "live" | "finished",
    events: [] as string[],
    battingTeam: "home" as "home" | "away",
    maxOvers: 6,
    innings: 1 as 1 | 2,
    firstInningsScore: null as { runs: number; wickets: number; team: "home" | "away" } | null,
    scoreNote: "",
    dirtyCount: 0,
  });

  const isSyncingRef = useRef(false);
  const pendingSyncPayloadRef = useRef<{
    matchId: string;
    status: string;
    homeScore: number;
    awayScore: number;
    wickets: number;
    balls: number;
    maxOvers: number;
    innings: 1 | 2;
    firstInningsScore: { runs: number; wickets: number; team: "home" | "away" } | null;
    currentOver: string;
    battingTeam: "home" | "away";
    winner?: string | null;
    loser?: string | null;
    recentEvents: string[];
    scoreNote: string;
  } | null>(null);

  // Background queue runner to send updates sequentially without racing or lagging
  const scheduleScoreSync = (payload: NonNullable<typeof pendingSyncPayloadRef.current>) => {
    pendingSyncPayloadRef.current = payload;
    if (!isSyncingRef.current) {
      runScoreSyncQueue();
    }
  };

  const runScoreSyncQueue = async () => {
    if (isSyncingRef.current) return;
    isSyncingRef.current = true;
    setSyncing(true);

    while (pendingSyncPayloadRef.current) {
      const payload = pendingSyncPayloadRef.current;
      pendingSyncPayloadRef.current = null;

      try {
        const res = await fetch("/api/scorer/score", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });
        if (res.ok) {
          setToast("Score synced & broadcasted live across NTU portal!");
          setTimeout(() => setToast(null), 1500);
        }
      } catch (err) {
        console.error("Score sync error:", err);
      }
    }

    // Finished syncing all queued items
    stateRef.current.dirtyCount = 0;
    isSyncingRef.current = false;
    setSyncing(false);
    await fetchMatches();
  };

  // Sync active match fields into local state when match changes or when no local clicks are dirty
  useEffect(() => {
    if (activeMatch) {
      const isDifferentMatch = stateRef.current.matchId !== activeMatch.id;
      // Do not overwrite local state if user is actively entering scores
      if (isDifferentMatch || stateRef.current.dirtyCount === 0) {
        const live = activeMatch.liveState;
        const h = live?.homeScore ?? activeMatch.score?.home ?? 0;
        const a = live?.awayScore ?? activeMatch.score?.away ?? 0;
        const w = live?.wickets ?? 0;
        const b = live?.balls ?? 0;
        const s = ((live?.status as "scheduled" | "live" | "finished") || activeMatch.status || "scheduled");
        const ev = live?.recentEvents || [];
        const bat = ((live?.battingTeam as "home" | "away") || "home");
        const mo = live?.maxOvers ?? 6;
        const inn = ((live?.innings as 1 | 2) ?? 1);
        const fs = ((live?.firstInningsScore as { runs: number; wickets: number; team: "home" | "away" }) ?? null);
        const note = live?.scoreNote ?? activeMatch.score?.note ?? "";

        stateRef.current = {
          matchId: activeMatch.id,
          homeScore: h,
          awayScore: a,
          wickets: w,
          balls: b,
          status: s,
          events: ev,
          battingTeam: bat,
          maxOvers: mo,
          innings: inn,
          firstInningsScore: fs,
          scoreNote: note,
          dirtyCount: 0,
        };

        setHomeScore(h);
        setAwayScore(a);
        setWickets(w);
        setBalls(b);
        setStatus(s);
        setEvents(ev);
        setBattingTeam(bat);
        setMaxOvers(mo);
        setInnings(inn);
        setFirstInningsScore(fs);
        setScoreNote(note);

        if (h > a) setSelectedWinner("home");
        else if (a > h) setSelectedWinner("away");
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
  const isBasketball = !isCricket && !!activeMatch?.sportId.toLowerCase().includes("basketball");
  const isFootball = !isCricket && !!activeMatch?.sportId.toLowerCase().includes("football");
  const isBadminton = !isCricket && !!activeMatch?.sportId.toLowerCase().includes("badminton");
  const isTableTennis = !isCricket && (!!activeMatch?.sportId.toLowerCase().includes("tabletennis") || !!activeMatch?.sportId.toLowerCase().includes("table tennis") || !!activeMatch?.sportId.toLowerCase().includes("tt"));

  // Basketball: quarter tracking (4 quarters of 8 mins)
  const [basketballQuarter, setBasketballQuarter] = useState(1);

  // Badminton: set tracking (best of 3 sets, 21 pts each)
  const [badmintonSets, setBadmintonSets] = useState<{ home: number; away: number }[]>([]);
  const [currentSetHome, setCurrentSetHome] = useState(0);
  const [currentSetAway, setCurrentSetAway] = useState(0);

  // Table Tennis: game tracking (best of 5 games, 11 pts each)
  const [ttGames, setTtGames] = useState<{ home: number; away: number }[]>([]);
  const [currentGameHome, setCurrentGameHome] = useState(0);
  const [currentGameAway, setCurrentGameAway] = useState(0);

  // Push score updates directly or through queue
  const pushScoreUpdate = async (
    newStatus = status,
    newHome = homeScore,
    newAway = awayScore,
    newWickets = wickets,
    newBalls = balls,
    newEvents = events,
    newNote = scoreNote,
    winner?: string | null,
    loser?: string | null,
    overrideBatting?: "home" | "away",
    overrideInnings?: 1 | 2,
    overrideFirstInnings?: { runs: number; wickets: number; team: "home" | "away" } | null,
    overrideMaxOvers?: number
  ) => {
    if (!activeMatch) return;
    const activeBatting = overrideBatting ?? stateRef.current.battingTeam;
    const activeInnings = overrideInnings ?? stateRef.current.innings;
    const activeFirstInnings = overrideFirstInnings !== undefined ? overrideFirstInnings : stateRef.current.firstInningsScore;
    const activeOvers = overrideMaxOvers ?? stateRef.current.maxOvers;

    scheduleScoreSync({
      matchId: activeMatch.id,
      status: newStatus,
      homeScore: newHome,
      awayScore: newAway,
      wickets: newWickets,
      balls: newBalls,
      maxOvers: activeOvers,
      innings: activeInnings,
      firstInningsScore: activeFirstInnings,
      currentOver: `${Math.floor(newBalls / 6)}.${newBalls % 6}`,
      battingTeam: activeBatting,
      winner,
      loser,
      recentEvents: newEvents.slice(0, 10),
      scoreNote: newNote,
    });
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
      setToast("Last scoring action was reversed.");
      setTimeout(() => setToast(null), 3000);
      stateRef.current.dirtyCount = 0;
      await fetchMatches();
    } catch (error: unknown) {
      setToast(error instanceof Error ? error.message : "Could not undo the latest score action.");
      setTimeout(() => setToast(null), 4000);
    } finally {
      setSyncing(false);
    }
  };

  const undoAllActions = async () => {
    if (!activeMatch) return;
    if (!confirm("Are you sure you want to RESET this match back to pristine 0-0? This will undo ALL overs, balls, and score actions.")) {
      return;
    }
    setSyncing(true);
    try {
      const response = await fetch("/api/scorer/undo", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ matchId: activeMatch.id, action: "reset_all" }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Could not reset match.");
      setToast("Match score reset completely back to 0-0.");
      stateRef.current = {
        matchId: activeMatch.id,
        homeScore: 0,
        awayScore: 0,
        balls: 0,
        wickets: 0,
        innings: 1,
        firstInningsScore: null,
        status: "scheduled",
        scoreNote: "",
        battingTeam: "home",
        maxOvers: stateRef.current.maxOvers,
        events: [],
        dirtyCount: 0,
      };
      setHomeScore(0);
      setAwayScore(0);
      setBalls(0);
      setWickets(0);
      setInnings(1);
      setFirstInningsScore(null);
      setStatus("scheduled");
      setSoftwareDecision(null);
      setEvents([]);
      setTimeout(() => setToast(null), 3000);
      await fetchMatches();
    } catch (error: unknown) {
      setToast(error instanceof Error ? error.message : "Could not reset match.");
      setTimeout(() => setToast(null), 4000);
    } finally {
      setSyncing(false);
    }
  };

  const maxBallsAllowed = maxOvers * 6;
  const isBallsLimitReached = balls >= maxBallsAllowed;
  const isWicketsLimitReached = wickets >= 10;
  const isCricketInningsOver = isCricket && (isBallsLimitReached || isWicketsLimitReached);

  // Cricket quick ball scoring - executes synchronously with 0 lag
  const addRuns = (r: number) => {
    if (!activeMatch || !isAuthorized || stateRef.current.status === "finished") return;
    const cur = stateRef.current;
    const maxAllowed = cur.maxOvers * 6;

    if (isCricket && (cur.balls >= maxAllowed || cur.wickets >= 10)) {
      setToast(`Innings limit reached (${cur.maxOvers} overs / ${maxAllowed} legal balls).`);
      return;
    }

    const isHome = cur.battingTeam === "home";
    const nextHome = isHome ? cur.homeScore + r : cur.homeScore;
    const nextAway = !isHome ? cur.awayScore + r : cur.awayScore;
    const nextBalls = cur.balls + 1;
    const overText = `${Math.floor(nextBalls / 6)}.${nextBalls % 6}`;
    const desc = `${r === 0 ? "Dot ball" : `${r} run${r > 1 ? "s" : ""}`} (Over ${overText})`;
    const nextEvents = [desc, ...cur.events];

    // Innings 1 check
    if (isCricket && cur.innings === 1 && nextBalls >= maxAllowed) {
      const firstRuns = isHome ? nextHome : nextAway;
      const firstScoreData = { runs: firstRuns, wickets: cur.wickets, team: cur.battingTeam };
      const nextBatting: "home" | "away" = isHome ? "away" : "home";
      const switchDesc = `Innings 1 Ended (${firstRuns}/${cur.wickets} in ${cur.maxOvers}.0 ov). Target is ${firstRuns + 1} runs. Innings 2 starts!`;
      const allEvents = [switchDesc, desc, ...cur.events];

      cur.homeScore = nextHome;
      cur.awayScore = nextAway;
      cur.balls = 0;
      cur.wickets = 0;
      cur.innings = 2;
      cur.battingTeam = nextBatting;
      cur.firstInningsScore = firstScoreData;
      cur.status = "live";
      cur.events = allEvents;
      cur.dirtyCount += 1;

      setHomeScore(nextHome);
      setAwayScore(nextAway);
      setBalls(0);
      setWickets(0);
      setInnings(2);
      setBattingTeam(nextBatting);
      setFirstInningsScore(firstScoreData);
      setStatus("live");
      setEvents(allEvents);
      setToast(`Innings 1 Complete! Target: ${firstRuns + 1} runs.`);

      scheduleScoreSync({
        matchId: activeMatch.id,
        status: "live",
        homeScore: nextHome,
        awayScore: nextAway,
        wickets: 0,
        balls: 0,
        maxOvers: cur.maxOvers,
        innings: 2,
        firstInningsScore: firstScoreData,
        currentOver: "0.0",
        battingTeam: nextBatting,
        recentEvents: allEvents.slice(0, 10),
        scoreNote: `Target: ${firstRuns + 1} runs`,
      });
      return;
    }

    // Innings 2 Chasing
    if (isCricket && cur.innings === 2 && cur.firstInningsScore) {
      const target = cur.firstInningsScore.runs + 1;
      const chasingRuns = isHome ? nextHome : nextAway;
      const chasingTeamName = isHome ? activeMatch.homeTeamName : activeMatch.awayTeamName;
      const defendingTeamName = isHome ? activeMatch.awayTeamName : activeMatch.homeTeamName;
      const chasingTeamId = isHome ? (activeMatch.homeTeamId || activeMatch.homeTeamName) : (activeMatch.awayTeamId || activeMatch.awayTeamName);
      const defendingTeamId = isHome ? (activeMatch.awayTeamId || activeMatch.awayTeamName) : (activeMatch.homeTeamId || activeMatch.homeTeamName);

      // Target chased successfully!
      if (chasingRuns >= target) {
        const wicketsLeft = 10 - cur.wickets;
        const winReason = `${chasingTeamName} won by ${wicketsLeft} wicket${wicketsLeft > 1 ? "s" : ""} (Achieved ${target} in ${overText} overs)!`;
        const finishDesc = `🏆 MATCH FINISHED: ${winReason}`;
        const allEvents = [finishDesc, desc, ...cur.events];

        cur.homeScore = nextHome;
        cur.awayScore = nextAway;
        cur.balls = nextBalls;
        cur.status = "finished";
        cur.scoreNote = winReason;
        cur.events = allEvents;
        cur.dirtyCount += 1;

        setHomeScore(nextHome);
        setAwayScore(nextAway);
        setBalls(nextBalls);
        setStatus("finished");
        setScoreNote(winReason);
        setEvents(allEvents);
        setToast(`🏆 Match Finished! ${winReason}`);

        scheduleScoreSync({
          matchId: activeMatch.id,
          status: "finished",
          homeScore: nextHome,
          awayScore: nextAway,
          wickets: cur.wickets,
          balls: nextBalls,
          maxOvers: cur.maxOvers,
          innings: 2,
          firstInningsScore: cur.firstInningsScore,
          currentOver: overText,
          battingTeam: cur.battingTeam,
          winner: chasingTeamId,
          loser: defendingTeamId,
          recentEvents: allEvents.slice(0, 10),
          scoreNote: winReason,
        });
        return;
      }

      // Overs exhausted in Innings 2
      if (nextBalls >= maxAllowed) {
        let winReason = "";
        let winId: string | null = null;
        let loseId: string | null = null;

        if (chasingRuns < cur.firstInningsScore.runs) {
          const runDiff = cur.firstInningsScore.runs - chasingRuns;
          winReason = `${defendingTeamName} won by ${runDiff} run${runDiff > 1 ? "s" : ""}!`;
          winId = defendingTeamId;
          loseId = chasingTeamId;
        } else if (chasingRuns === cur.firstInningsScore.runs) {
          winReason = `Scores Level (${chasingRuns} - ${cur.firstInningsScore.runs})! Match Tied!`;
        }

        const finishDesc = `🏆 MATCH FINISHED: ${winReason}`;
        const allEvents = [finishDesc, desc, ...cur.events];

        cur.homeScore = nextHome;
        cur.awayScore = nextAway;
        cur.balls = nextBalls;
        cur.status = "finished";
        cur.scoreNote = winReason;
        cur.events = allEvents;
        cur.dirtyCount += 1;

        setHomeScore(nextHome);
        setAwayScore(nextAway);
        setBalls(nextBalls);
        setStatus("finished");
        setScoreNote(winReason);
        setEvents(allEvents);
        setToast(`🏆 Match Finished! ${winReason}`);

        scheduleScoreSync({
          matchId: activeMatch.id,
          status: "finished",
          homeScore: nextHome,
          awayScore: nextAway,
          wickets: cur.wickets,
          balls: nextBalls,
          maxOvers: cur.maxOvers,
          innings: 2,
          firstInningsScore: cur.firstInningsScore,
          currentOver: overText,
          battingTeam: cur.battingTeam,
          winner: winId,
          loser: loseId,
          recentEvents: allEvents.slice(0, 10),
          scoreNote: winReason,
        });
        return;
      }
    }

    // Normal ball
    cur.homeScore = nextHome;
    cur.awayScore = nextAway;
    cur.balls = nextBalls;
    cur.status = "live";
    cur.events = nextEvents;
    cur.dirtyCount += 1;

    setHomeScore(nextHome);
    setAwayScore(nextAway);
    setBalls(nextBalls);
    setStatus("live");
    setEvents(nextEvents);

    scheduleScoreSync({
      matchId: activeMatch.id,
      status: "live",
      homeScore: nextHome,
      awayScore: nextAway,
      wickets: cur.wickets,
      balls: nextBalls,
      maxOvers: cur.maxOvers,
      innings: cur.innings,
      firstInningsScore: cur.firstInningsScore,
      currentOver: overText,
      battingTeam: cur.battingTeam,
      recentEvents: nextEvents.slice(0, 10),
      scoreNote: cur.scoreNote,
    });
  };

  const addWicket = () => {
    if (!activeMatch || !isAuthorized || stateRef.current.status === "finished") return;
    const cur = stateRef.current;
    const maxAllowed = cur.maxOvers * 6;

    if (isCricket && (cur.balls >= maxAllowed || cur.wickets >= 10)) {
      setToast(`Innings limit reached (${cur.maxOvers} overs / ${maxAllowed} legal balls).`);
      return;
    }

    const isHome = cur.battingTeam === "home";
    const nextWickets = cur.wickets + 1;
    const nextBalls = cur.balls + 1;
    const overText = `${Math.floor(nextBalls / 6)}.${nextBalls % 6}`;
    const desc = `OUT! Wicket fallen (${nextWickets}/10) (Over ${overText})`;
    const nextEvents = [desc, ...cur.events];

    if (isCricket) {
      if (cur.innings === 1) {
        if (nextWickets >= 10 || nextBalls >= maxAllowed) {
          const firstRuns = isHome ? cur.homeScore : cur.awayScore;
          const firstScoreData = { runs: firstRuns, wickets: nextWickets, team: cur.battingTeam };
          const nextBatting: "home" | "away" = isHome ? "away" : "home";
          const switchDesc = `All Out / Innings 1 Ended (${firstRuns}/${nextWickets}). Target is ${firstRuns + 1} runs. Innings 2 starts!`;
          const allEvents = [switchDesc, desc, ...cur.events];

          cur.wickets = 0;
          cur.balls = 0;
          cur.innings = 2;
          cur.battingTeam = nextBatting;
          cur.firstInningsScore = firstScoreData;
          cur.status = "live";
          cur.events = allEvents;
          cur.dirtyCount += 1;

          setWickets(0);
          setBalls(0);
          setInnings(2);
          setBattingTeam(nextBatting);
          setFirstInningsScore(firstScoreData);
          setStatus("live");
          setEvents(allEvents);
          setToast(`Innings 1 complete! Target: ${firstRuns + 1} runs.`);

          scheduleScoreSync({
            matchId: activeMatch.id,
            status: "live",
            homeScore: cur.homeScore,
            awayScore: cur.awayScore,
            wickets: 0,
            balls: 0,
            maxOvers: cur.maxOvers,
            innings: 2,
            firstInningsScore: firstScoreData,
            currentOver: "0.0",
            battingTeam: nextBatting,
            recentEvents: allEvents.slice(0, 10),
            scoreNote: `Target: ${firstRuns + 1} runs`,
          });
          return;
        }
      } else if (cur.innings === 2 && cur.firstInningsScore) {
        const chasingRuns = isHome ? cur.homeScore : cur.awayScore;
        const chasingTeamName = isHome ? activeMatch.homeTeamName : activeMatch.awayTeamName;
        const defendingTeamName = isHome ? activeMatch.awayTeamName : activeMatch.homeTeamName;
        const chasingTeamId = isHome ? (activeMatch.homeTeamId || activeMatch.homeTeamName) : (activeMatch.awayTeamId || activeMatch.awayTeamName);
        const defendingTeamId = isHome ? (activeMatch.awayTeamId || activeMatch.awayTeamName) : (activeMatch.homeTeamId || activeMatch.homeTeamName);

        if (nextWickets >= 10 || nextBalls >= maxAllowed) {
          let winReason = "";
          let winId: string | null = null;
          let loseId: string | null = null;

          if (chasingRuns < cur.firstInningsScore.runs) {
            const runDiff = cur.firstInningsScore.runs - chasingRuns;
            winReason = `${defendingTeamName} won by ${runDiff} run${runDiff > 1 ? "s" : ""} (All out for ${chasingRuns})!`;
            winId = defendingTeamId;
            loseId = chasingTeamId;
          } else if (chasingRuns === cur.firstInningsScore.runs) {
            winReason = `Scores Level (${chasingRuns} - ${cur.firstInningsScore.runs})! Match Tied!`;
          }

          const finishDesc = `🏆 MATCH FINISHED: ${winReason}`;
          const allEvents = [finishDesc, desc, ...cur.events];

          cur.wickets = nextWickets;
          cur.balls = nextBalls;
          cur.status = "finished";
          cur.scoreNote = winReason;
          cur.events = allEvents;
          cur.dirtyCount += 1;

          setWickets(nextWickets);
          setBalls(nextBalls);
          setStatus("finished");
          setScoreNote(winReason);
          setEvents(allEvents);
          setToast(`🏆 Match Finished! ${winReason}`);

          scheduleScoreSync({
            matchId: activeMatch.id,
            status: "finished",
            homeScore: cur.homeScore,
            awayScore: cur.awayScore,
            wickets: nextWickets,
            balls: nextBalls,
            maxOvers: cur.maxOvers,
            innings: 2,
            firstInningsScore: cur.firstInningsScore,
            currentOver: overText,
            battingTeam: cur.battingTeam,
            winner: winId,
            loser: loseId,
            recentEvents: allEvents.slice(0, 10),
            scoreNote: winReason,
          });
          return;
        }
      }
    }

    cur.wickets = nextWickets;
    cur.balls = nextBalls;
    cur.status = "live";
    cur.events = nextEvents;
    cur.dirtyCount += 1;

    setWickets(nextWickets);
    setBalls(nextBalls);
    setStatus("live");
    setEvents(nextEvents);

    scheduleScoreSync({
      matchId: activeMatch.id,
      status: "live",
      homeScore: cur.homeScore,
      awayScore: cur.awayScore,
      wickets: nextWickets,
      balls: nextBalls,
      maxOvers: cur.maxOvers,
      innings: cur.innings,
      firstInningsScore: cur.firstInningsScore,
      currentOver: overText,
      battingTeam: cur.battingTeam,
      recentEvents: nextEvents.slice(0, 10),
      scoreNote: cur.scoreNote,
    });
  };

  const addExtra = (type: "Wide" | "No-Ball") => {
    if (!activeMatch || !isAuthorized || stateRef.current.status === "finished") return;
    const cur = stateRef.current;
    const isHome = cur.battingTeam === "home";
    const nextHome = isHome ? cur.homeScore + 1 : cur.homeScore;
    const nextAway = !isHome ? cur.awayScore + 1 : cur.awayScore;
    const desc = `${type} (+1 run, extra)`;
    const nextEvents = [desc, ...cur.events];

    // In innings 2, check if extra achieves target!
    if (isCricket && cur.innings === 2 && cur.firstInningsScore) {
      const target = cur.firstInningsScore.runs + 1;
      const chasingRuns = isHome ? nextHome : nextAway;
      const chasingTeamName = isHome ? activeMatch.homeTeamName : activeMatch.awayTeamName;
      const defendingTeamName = isHome ? activeMatch.awayTeamName : activeMatch.homeTeamName;
      const chasingTeamId = isHome ? (activeMatch.homeTeamId || activeMatch.homeTeamName) : (activeMatch.awayTeamId || activeMatch.awayTeamName);
      const defendingTeamId = isHome ? (activeMatch.awayTeamId || activeMatch.awayTeamName) : (activeMatch.homeTeamId || activeMatch.homeTeamName);

      if (chasingRuns >= target) {
        const wicketsLeft = 10 - cur.wickets;
        const winReason = `${chasingTeamName} won by ${wicketsLeft} wicket${wicketsLeft > 1 ? "s" : ""} (Target ${target} achieved on extra)!`;
        const finishDesc = `🏆 MATCH FINISHED: ${winReason}`;
        const allEvents = [finishDesc, desc, ...cur.events];

        cur.homeScore = nextHome;
        cur.awayScore = nextAway;
        cur.status = "finished";
        cur.scoreNote = winReason;
        cur.events = allEvents;
        cur.dirtyCount += 1;

        setHomeScore(nextHome);
        setAwayScore(nextAway);
        setStatus("finished");
        setScoreNote(winReason);
        setEvents(allEvents);
        setToast(`🏆 Match Finished! ${winReason}`);

        scheduleScoreSync({
          matchId: activeMatch.id,
          status: "finished",
          homeScore: nextHome,
          awayScore: nextAway,
          wickets: cur.wickets,
          balls: cur.balls,
          maxOvers: cur.maxOvers,
          innings: 2,
          firstInningsScore: cur.firstInningsScore,
          currentOver: `${Math.floor(cur.balls / 6)}.${cur.balls % 6}`,
          battingTeam: cur.battingTeam,
          winner: chasingTeamId,
          loser: defendingTeamId,
          recentEvents: allEvents.slice(0, 10),
          scoreNote: winReason,
        });
        return;
      }
    }

    cur.homeScore = nextHome;
    cur.awayScore = nextAway;
    cur.status = "live";
    cur.events = nextEvents;
    cur.dirtyCount += 1;

    setHomeScore(nextHome);
    setAwayScore(nextAway);
    setStatus("live");
    setEvents(nextEvents);

    scheduleScoreSync({
      matchId: activeMatch.id,
      status: "live",
      homeScore: nextHome,
      awayScore: nextAway,
      wickets: cur.wickets,
      balls: cur.balls,
      maxOvers: cur.maxOvers,
      innings: cur.innings,
      firstInningsScore: cur.firstInningsScore,
      currentOver: `${Math.floor(cur.balls / 6)}.${cur.balls % 6}`,
      battingTeam: cur.battingTeam,
      recentEvents: nextEvents.slice(0, 10),
      scoreNote: cur.scoreNote,
    });
  };

  // Switch Innings
  const handleSwitchInnings = () => {
    if (!activeMatch) return;
    const cur = stateRef.current;
    const firstScore = cur.battingTeam === "home" ? cur.homeScore : cur.awayScore;
    const firstScoreData = {
      runs: firstScore,
      wickets: cur.wickets,
      team: cur.battingTeam,
    };
    const nextBatting: "home" | "away" = cur.battingTeam === "home" ? "away" : "home";
    const desc = `Innings 1 Ended (${firstScore}/${cur.wickets}). Target set: ${firstScore + 1} runs. Innings 2 begins!`;
    const nextEvents = [desc, ...cur.events];

    cur.firstInningsScore = firstScoreData;
    cur.innings = 2;
    cur.battingTeam = nextBatting;
    cur.balls = 0;
    cur.wickets = 0;
    cur.events = nextEvents;
    cur.dirtyCount += 1;

    setFirstInningsScore(firstScoreData);
    setInnings(2);
    setBattingTeam(nextBatting);
    setBalls(0);
    setWickets(0);
    setEvents(nextEvents);
    setToast(`Innings 1 ended. Target is ${firstScore + 1}.`);

    scheduleScoreSync({
      matchId: activeMatch.id,
      status: "live",
      homeScore: cur.homeScore,
      awayScore: cur.awayScore,
      wickets: 0,
      balls: 0,
      maxOvers: cur.maxOvers,
      innings: 2,
      firstInningsScore: firstScoreData,
      currentOver: "0.0",
      battingTeam: nextBatting,
      recentEvents: nextEvents.slice(0, 10),
      scoreNote: desc,
    });
  };

  // Football & Generic Court Sports scoring
  const addGoal = (team: "home" | "away") => {
    if (!activeMatch || !isAuthorized) return;
    const cur = stateRef.current;
    const nextHome = team === "home" ? cur.homeScore + 1 : cur.homeScore;
    const nextAway = team === "away" ? cur.awayScore + 1 : cur.awayScore;
    const teamName = team === "home" ? activeMatch.homeTeamName : activeMatch.awayTeamName;
    const desc = `GOAL / POINT scored by ${teamName}! (${nextHome} - ${nextAway})`;
    const nextEvents = [desc, ...cur.events];

    cur.homeScore = nextHome;
    cur.awayScore = nextAway;
    cur.status = "live";
    cur.events = nextEvents;
    cur.dirtyCount += 1;

    setHomeScore(nextHome);
    setAwayScore(nextAway);
    setStatus("live");
    setEvents(nextEvents);

    scheduleScoreSync({
      matchId: activeMatch.id,
      status: "live",
      homeScore: nextHome,
      awayScore: nextAway,
      wickets: cur.wickets,
      balls: cur.balls,
      maxOvers: cur.maxOvers,
      innings: cur.innings,
      firstInningsScore: cur.firstInningsScore,
      currentOver: `${Math.floor(cur.balls / 6)}.${cur.balls % 6}`,
      battingTeam: cur.battingTeam,
      recentEvents: nextEvents.slice(0, 10),
      scoreNote: cur.scoreNote,
    });
  };

  // Basketball point addition (+1, +2, +3)
  const addBasketballPoints = (team: "home" | "away", points: number, label: string) => {
    if (!activeMatch || !isAuthorized) return;
    const cur = stateRef.current;
    const nextHome = team === "home" ? cur.homeScore + points : cur.homeScore;
    const nextAway = team === "away" ? cur.awayScore + points : cur.awayScore;
    const teamName = team === "home" ? activeMatch.homeTeamName : activeMatch.awayTeamName;
    const desc = `${label}! ${teamName} +${points} pts (${nextHome} - ${nextAway})`;
    const nextEvents = [desc, ...cur.events];

    cur.homeScore = nextHome;
    cur.awayScore = nextAway;
    cur.status = "live";
    cur.events = nextEvents;
    cur.dirtyCount += 1;

    setHomeScore(nextHome);
    setAwayScore(nextAway);
    setStatus("live");
    setEvents(nextEvents);

    scheduleScoreSync({
      matchId: activeMatch.id,
      status: "live",
      homeScore: nextHome,
      awayScore: nextAway,
      wickets: cur.wickets,
      balls: cur.balls,
      maxOvers: cur.maxOvers,
      innings: cur.innings,
      firstInningsScore: cur.firstInningsScore,
      currentOver: `${Math.floor(cur.balls / 6)}.${cur.balls % 6}`,
      battingTeam: cur.battingTeam,
      recentEvents: nextEvents.slice(0, 10),
      scoreNote: cur.scoreNote,
    });
  };

  // Score correction (decrement)
  const adjustScore = (team: "home" | "away", delta: number, label: string) => {
    if (!activeMatch || !isAuthorized) return;
    const cur = stateRef.current;
    const nextHome = team === "home" ? Math.max(0, cur.homeScore + delta) : cur.homeScore;
    const nextAway = team === "away" ? Math.max(0, cur.awayScore + delta) : cur.awayScore;
    const teamName = team === "home" ? activeMatch.homeTeamName : activeMatch.awayTeamName;
    const desc = `Score correction: ${teamName} ${delta > 0 ? `+${delta}` : delta} (${nextHome} - ${nextAway})`;
    const nextEvents = [desc, ...cur.events];

    cur.homeScore = nextHome;
    cur.awayScore = nextAway;
    cur.events = nextEvents;
    cur.dirtyCount += 1;

    setHomeScore(nextHome);
    setAwayScore(nextAway);
    setEvents(nextEvents);

    scheduleScoreSync({
      matchId: activeMatch.id,
      status: cur.status,
      homeScore: nextHome,
      awayScore: nextAway,
      wickets: cur.wickets,
      balls: cur.balls,
      maxOvers: cur.maxOvers,
      innings: cur.innings,
      firstInningsScore: cur.firstInningsScore,
      currentOver: `${Math.floor(cur.balls / 6)}.${cur.balls % 6}`,
      battingTeam: cur.battingTeam,
      recentEvents: nextEvents.slice(0, 10),
      scoreNote: cur.scoreNote,
    });
  };

  const toggleStatus = (nextStat: "scheduled" | "live") => {
    if (!activeMatch) return;
    const cur = stateRef.current;
    cur.status = nextStat;
    const desc = `Match marked as ${nextStat.toUpperCase()}`;
    const nextEvents = [desc, ...cur.events];
    cur.events = nextEvents;
    cur.dirtyCount += 1;

    setStatus(nextStat);
    setEvents(nextEvents);
    if (nextStat === "live") {
      setTimerRunning(true);
    } else {
      setTimerRunning(false);
    }

    scheduleScoreSync({
      matchId: activeMatch.id,
      status: nextStat,
      homeScore: cur.homeScore,
      awayScore: cur.awayScore,
      wickets: cur.wickets,
      balls: cur.balls,
      maxOvers: cur.maxOvers,
      innings: cur.innings,
      firstInningsScore: cur.firstInningsScore,
      currentOver: `${Math.floor(cur.balls / 6)}.${cur.balls % 6}`,
      battingTeam: cur.battingTeam,
      recentEvents: nextEvents.slice(0, 10),
      scoreNote: cur.scoreNote,
    });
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
                          {[1,2,3,4,5,6,7,8,9,10,11,12,13,14,15,16,17,18,19,20].map(n => (
                            <option key={n} value={n}>{n} Over{n > 1 ? "s" : ""}{n === 6 ? " (Standard)" : n === 10 ? " (Gala)" : n === 20 ? " (T20)" : ""}</option>
                          ))}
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

                  {/* Timed Match Clock for court/field sports */}
                  {!isCricket && !isBadminton && !isTableTennis && (
                    <div className="mb-6 p-4 rounded-2xl bg-slate-950 border border-slate-800 flex flex-wrap items-center justify-between gap-4">
                      <div className="flex items-center gap-3">
                        <span className="text-xs font-bold uppercase tracking-wider text-slate-400">
                          {isBasketball ? "Quarter:" : "Period:"}
                        </span>
                        {isBasketball ? (
                          <div className="flex gap-1">
                            {[1,2,3,4].map(q => (
                              <button key={q} onClick={() => setBasketballQuarter(q)}
                                className={`w-8 h-8 rounded-lg text-xs font-bold transition ${basketballQuarter === q ? "bg-amber-400 text-slate-950" : "bg-slate-800 text-slate-400 hover:text-white"}`}>
                                Q{q}
                              </button>
                            ))}
                          </div>
                        ) : (
                          <span className="text-xs text-slate-300 font-mono">30 Mins (Two 15m Halves)</span>
                        )}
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
                          onClick={() => { setTimerRunning(false); setMatchSeconds(isBasketball ? 480 : 1800); }}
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
                    <div className="flex items-center gap-2">
                      {activeMatch.liveState?.canUndo && (
                        <button
                          type="button"
                          onClick={undoLastAction}
                          disabled={!isAuthorized || syncing}
                          className="rounded-full border border-amber-500/40 bg-amber-500/10 px-3 py-1 text-xs font-bold text-amber-300 disabled:cursor-not-allowed disabled:opacity-50 flex items-center gap-1.5"
                        >
                          ↩ Undo Last
                        </button>
                      )}
                      {isAuthorized && (
                        <button
                          type="button"
                          onClick={undoAllActions}
                          disabled={syncing}
                          className="rounded-full border border-red-500/40 bg-red-500/10 px-3 py-1 text-xs font-bold text-red-300 disabled:cursor-not-allowed disabled:opacity-50 flex items-center gap-1.5"
                        >
                          🗑 Reset All (0-0)
                        </button>
                      )}
                    </div>
                  </div>

                  {isCricket ? (
                    <div className="space-y-4">
                      {/* Innings over lock banner */}
                      {isCricketInningsOver && status !== "finished" && innings === 1 && (
                        <div className="p-4 rounded-2xl bg-amber-500/10 border-2 border-amber-400/50 flex items-center justify-between gap-4">
                          <div>
                            <p className="text-xs font-black uppercase tracking-wider text-amber-300">Innings 1 Complete — {balls >= maxBallsAllowed ? `${maxOvers}.0 Overs Bowled` : "All Out 10 Wickets"}</p>
                            <p className="text-xs text-amber-200/70 mt-0.5">Target = {(battingTeam === "home" ? homeScore : awayScore) + 1} runs. Please switch to Innings 2 to continue scoring.</p>
                          </div>
                          <button
                            onClick={handleSwitchInnings}
                            disabled={syncing}
                            className="px-5 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-black text-xs shadow-xl active:scale-95 transition-all"
                          >
                            Start Innings 2 ➔
                          </button>
                        </div>
                      )}
                      {isCricketInningsOver && status !== "finished" && innings === 2 && (
                        <div className="p-4 rounded-2xl bg-emerald-500/10 border-2 border-emerald-400/50 text-center">
                          <p className="text-xs font-black uppercase tracking-wider text-emerald-300">Innings 2 Complete — Use Conclude Match to finalise the result.</p>
                        </div>
                      )}
                      <div className={`space-y-4 ${(!isAuthorized || status === "finished" || isCricketInningsOver) ? "opacity-50 pointer-events-none" : ""}`}>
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
                          {innings === 1 && !isCricketInningsOver && (
                            <button
                              onClick={handleSwitchInnings}
                              className="px-4 py-2 bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold rounded-xl text-xs ml-auto shadow-md"
                            >
                              End Innings 1 &amp; Switch ➔
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  ) : isBasketball ? (
                    /* ── BASKETBALL SCORING PAD ── */
                    <div className={`space-y-4 ${!isAuthorized || status === "finished" ? "opacity-50 pointer-events-none" : ""}`}>
                      <div className="grid grid-cols-2 gap-4">
                        {/* Home Team */}
                        <div className="space-y-2">
                          <p className="text-xs font-bold text-slate-300 text-center">{activeMatch.homeTeamName}</p>
                          <button onClick={() => addBasketballPoints("home", 2, "+2 Points")}
                            className="w-full py-3.5 bg-sky-700 hover:bg-sky-600 text-white rounded-2xl font-bold text-sm active:scale-95 transition-all shadow-lg">
                            +2 Points
                          </button>
                          <button onClick={() => addBasketballPoints("home", 3, "3-POINTER")}
                            className="w-full py-3.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded-2xl font-bold text-sm active:scale-95 transition-all shadow-lg">
                            +3 Points (3-Pointer)
                          </button>
                          <button onClick={() => addBasketballPoints("home", 1, "Free Throw")}
                            className="w-full py-2.5 bg-slate-700 hover:bg-slate-600 text-slate-200 rounded-2xl font-semibold text-xs active:scale-95 transition-all">
                            +1 Free Throw
                          </button>
                        </div>
                        {/* Away Team */}
                        <div className="space-y-2">
                          <p className="text-xs font-bold text-slate-300 text-center">{activeMatch.awayTeamName}</p>
                          <button onClick={() => addBasketballPoints("away", 2, "+2 Points")}
                            className="w-full py-3.5 bg-sky-700 hover:bg-sky-600 text-white rounded-2xl font-bold text-sm active:scale-95 transition-all shadow-lg">
                            +2 Points
                          </button>
                          <button onClick={() => addBasketballPoints("away", 3, "3-POINTER")}
                            className="w-full py-3.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded-2xl font-bold text-sm active:scale-95 transition-all shadow-lg">
                            +3 Points (3-Pointer)
                          </button>
                          <button onClick={() => addBasketballPoints("away", 1, "Free Throw")}
                            className="w-full py-2.5 bg-slate-700 hover:bg-slate-600 text-slate-200 rounded-2xl font-semibold text-xs active:scale-95 transition-all">
                            +1 Free Throw
                          </button>
                        </div>
                      </div>
                      <div className="pt-3 border-t border-slate-800 flex flex-wrap gap-2">
                        <span className="text-xs text-slate-400 font-semibold self-center">Quarter {basketballQuarter} of 4 · 8 min period</span>
                        {homeScore > 0 && (
                          <button onClick={() => adjustScore("home", -2, "Correction")}
                            className="px-3 py-1.5 bg-red-900/60 hover:bg-red-800/60 text-red-300 rounded-xl text-xs font-semibold border border-red-800/40">
                            -{activeMatch.homeTeamName} -2 (Correction)
                          </button>
                        )}
                        {awayScore > 0 && (
                          <button onClick={() => adjustScore("away", -2, "Correction")}
                            className="px-3 py-1.5 bg-red-900/60 hover:bg-red-800/60 text-red-300 rounded-xl text-xs font-semibold border border-red-800/40">
                            -{activeMatch.awayTeamName} -2 (Correction)
                          </button>
                        )}
                      </div>
                    </div>
                  ) : isFootball ? (
                    /* ── FOOTBALL SCORING PAD ── */
                    <div className={`space-y-4 ${!isAuthorized || status === "finished" ? "opacity-50 pointer-events-none" : ""}`}>
                      <div className="grid grid-cols-2 gap-4">
                        <button onClick={() => addGoal("home")}
                          className="py-5 bg-emerald-600 hover:bg-emerald-500 text-white rounded-2xl font-bold text-base shadow-lg active:scale-95 transition-all">
                          ⚽ GOAL! ({activeMatch.homeTeamName})
                        </button>
                        <button onClick={() => addGoal("away")}
                          className="py-5 bg-emerald-600 hover:bg-emerald-500 text-white rounded-2xl font-bold text-base shadow-lg active:scale-95 transition-all">
                          ⚽ GOAL! ({activeMatch.awayTeamName})
                        </button>
                      </div>
                      <div className="flex flex-wrap gap-2 pt-2 border-t border-slate-800">
                        {homeScore > 0 && (
                          <button onClick={() => adjustScore("home", -1, "Cancel Goal")}
                            className="px-3 py-1.5 bg-red-900/60 hover:bg-red-800/60 text-red-300 rounded-xl text-xs font-semibold border border-red-800/40">
                            Cancel {activeMatch.homeTeamName} Goal
                          </button>
                        )}
                        {awayScore > 0 && (
                          <button onClick={() => adjustScore("away", -1, "Cancel Goal")}
                            className="px-3 py-1.5 bg-red-900/60 hover:bg-red-800/60 text-red-300 rounded-xl text-xs font-semibold border border-red-800/40">
                            Cancel {activeMatch.awayTeamName} Goal
                          </button>
                        )}
                      </div>
                    </div>
                  ) : isBadminton ? (
                    /* ── BADMINTON SCORING PAD ── */
                    <div className={`space-y-4 ${!isAuthorized || status === "finished" ? "opacity-50 pointer-events-none" : ""}`}>
                      <div className="flex items-center gap-3 mb-2">
                        <span className="text-xs font-bold uppercase tracking-wider text-amber-400">Set {badmintonSets.length + 1} of 3</span>
                        <span className="text-xs text-slate-400">21 points to win a set (best of 3 sets)</span>
                      </div>
                      {badmintonSets.length > 0 && (
                        <div className="flex gap-2 mb-3">
                          {badmintonSets.map((s, i) => (
                            <span key={i} className={`px-2.5 py-1 rounded-lg text-xs font-bold border ${
                              s.home > s.away ? "bg-emerald-950 border-emerald-700 text-emerald-300" :
                              s.away > s.home ? "bg-red-950 border-red-700 text-red-300" :
                              "bg-slate-800 border-slate-700 text-slate-300"
                            }`}>Set {i+1}: {s.home}–{s.away}</span>
                          ))}
                        </div>
                      )}
                      <div className="p-3 bg-slate-950 rounded-2xl border border-slate-800 text-center mb-2">
                        <span className="text-3xl font-black text-amber-300 font-mono">{currentSetHome} – {currentSetAway}</span>
                        <p className="text-xs text-slate-400 mt-1">Current Set Points</p>
                      </div>
                      <div className="grid grid-cols-2 gap-4">
                        <button onClick={() => {
                          const next = currentSetHome + 1;
                          setCurrentSetHome(next);
                          const totalHome = homeScore + 1;
                          setHomeScore(totalHome);
                          const desc = `Point: ${activeMatch.homeTeamName} (Set ${badmintonSets.length + 1}: ${next}–${currentSetAway})`;
                          const nextEvents = [desc, ...events];
                          setEvents(nextEvents);
                          pushScoreUpdate("live", totalHome, awayScore, wickets, balls, nextEvents);
                          if (next >= 21 && next - currentSetAway >= 2) {
                            const newSets = [...badmintonSets, { home: next, away: currentSetAway }];
                            setBadmintonSets(newSets);
                            setCurrentSetHome(0); setCurrentSetAway(0);
                            const setsWonHome = newSets.filter(s => s.home > s.away).length;
                            const setsWonAway = newSets.filter(s => s.away > s.home).length;
                            const setDesc = `Set ${newSets.length} won by ${activeMatch.homeTeamName}! (${setsWonHome}–${setsWonAway} sets)`;
                            pushScoreUpdate("live", totalHome, awayScore, setsWonHome, setsWonAway, [setDesc, ...nextEvents]);
                          }
                        }}
                          className="py-4 bg-emerald-700 hover:bg-emerald-600 text-white rounded-2xl font-bold text-sm active:scale-95 transition-all shadow-lg">
                          Point: {activeMatch.homeTeamName}
                        </button>
                        <button onClick={() => {
                          const next = currentSetAway + 1;
                          setCurrentSetAway(next);
                          const totalAway = awayScore + 1;
                          setAwayScore(totalAway);
                          const desc = `Point: ${activeMatch.awayTeamName} (Set ${badmintonSets.length + 1}: ${currentSetHome}–${next})`;
                          const nextEvents = [desc, ...events];
                          setEvents(nextEvents);
                          pushScoreUpdate("live", homeScore, totalAway, wickets, balls, nextEvents);
                          if (next >= 21 && next - currentSetHome >= 2) {
                            const newSets = [...badmintonSets, { home: currentSetHome, away: next }];
                            setBadmintonSets(newSets);
                            setCurrentSetHome(0); setCurrentSetAway(0);
                            const setsWonHome = newSets.filter(s => s.home > s.away).length;
                            const setsWonAway = newSets.filter(s => s.away > s.home).length;
                            const setDesc = `Set ${newSets.length} won by ${activeMatch.awayTeamName}! (${setsWonHome}–${setsWonAway} sets)`;
                            pushScoreUpdate("live", homeScore, totalAway, setsWonHome, setsWonAway, [setDesc, ...nextEvents]);
                          }
                        }}
                          className="py-4 bg-emerald-700 hover:bg-emerald-600 text-white rounded-2xl font-bold text-sm active:scale-95 transition-all shadow-lg">
                          Point: {activeMatch.awayTeamName}
                        </button>
                      </div>
                      <p className="text-xs text-center text-slate-500">Score auto-advances to next set at 21 pts (2-pt lead rule)</p>
                    </div>
                  ) : isTableTennis ? (
                    /* ── TABLE TENNIS SCORING PAD ── */
                    <div className={`space-y-4 ${!isAuthorized || status === "finished" ? "opacity-50 pointer-events-none" : ""}`}>
                      <div className="flex items-center gap-3 mb-2">
                        <span className="text-xs font-bold uppercase tracking-wider text-amber-400">Game {ttGames.length + 1} of 5</span>
                        <span className="text-xs text-slate-400">11 points to win a game (best of 5 games)</span>
                      </div>
                      {ttGames.length > 0 && (
                        <div className="flex gap-2 mb-3">
                          {ttGames.map((g, i) => (
                            <span key={i} className={`px-2.5 py-1 rounded-lg text-xs font-bold border ${
                              g.home > g.away ? "bg-emerald-950 border-emerald-700 text-emerald-300" :
                              g.away > g.home ? "bg-red-950 border-red-700 text-red-300" :
                              "bg-slate-800 border-slate-700 text-slate-300"
                            }`}>G{i+1}: {g.home}–{g.away}</span>
                          ))}
                        </div>
                      )}
                      <div className="p-3 bg-slate-950 rounded-2xl border border-slate-800 text-center mb-2">
                        <span className="text-3xl font-black text-amber-300 font-mono">{currentGameHome} – {currentGameAway}</span>
                        <p className="text-xs text-slate-400 mt-1">Current Game Points</p>
                      </div>
                      <div className="grid grid-cols-2 gap-4">
                        <button onClick={() => {
                          const next = currentGameHome + 1;
                          setCurrentGameHome(next);
                          const totalHome = homeScore + 1;
                          setHomeScore(totalHome);
                          const desc = `Point: ${activeMatch.homeTeamName} (Game ${ttGames.length + 1}: ${next}–${currentGameAway})`;
                          const nextEvents = [desc, ...events];
                          setEvents(nextEvents);
                          pushScoreUpdate("live", totalHome, awayScore, wickets, balls, nextEvents);
                          if (next >= 11 && next - currentGameAway >= 2) {
                            const newGames = [...ttGames, { home: next, away: currentGameAway }];
                            setTtGames(newGames);
                            setCurrentGameHome(0); setCurrentGameAway(0);
                            const gamesWonHome = newGames.filter(g => g.home > g.away).length;
                            const gamesWonAway = newGames.filter(g => g.away > g.home).length;
                            const gameDesc = `Game ${newGames.length} won by ${activeMatch.homeTeamName}! (${gamesWonHome}–${gamesWonAway} games)`;
                            pushScoreUpdate("live", gamesWonHome, gamesWonAway, gamesWonHome, gamesWonAway, [gameDesc, ...nextEvents]);
                          }
                        }}
                          className="py-4 bg-sky-700 hover:bg-sky-600 text-white rounded-2xl font-bold text-sm active:scale-95 transition-all shadow-lg">
                          🏓 Point: {activeMatch.homeTeamName}
                        </button>
                        <button onClick={() => {
                          const next = currentGameAway + 1;
                          setCurrentGameAway(next);
                          const totalAway = awayScore + 1;
                          setAwayScore(totalAway);
                          const desc = `Point: ${activeMatch.awayTeamName} (Game ${ttGames.length + 1}: ${currentGameHome}–${next})`;
                          const nextEvents = [desc, ...events];
                          setEvents(nextEvents);
                          pushScoreUpdate("live", homeScore, totalAway, wickets, balls, nextEvents);
                          if (next >= 11 && next - currentGameHome >= 2) {
                            const newGames = [...ttGames, { home: currentGameHome, away: next }];
                            setTtGames(newGames);
                            setCurrentGameHome(0); setCurrentGameAway(0);
                            const gamesWonHome = newGames.filter(g => g.home > g.away).length;
                            const gamesWonAway = newGames.filter(g => g.away > g.home).length;
                            const gameDesc = `Game ${newGames.length} won by ${activeMatch.awayTeamName}! (${gamesWonHome}–${gamesWonAway} games)`;
                            pushScoreUpdate("live", gamesWonHome, gamesWonAway, gamesWonHome, gamesWonAway, [gameDesc, ...nextEvents]);
                          }
                        }}
                          className="py-4 bg-sky-700 hover:bg-sky-600 text-white rounded-2xl font-bold text-sm active:scale-95 transition-all shadow-lg">
                          🏓 Point: {activeMatch.awayTeamName}
                        </button>
                      </div>
                      <p className="text-xs text-center text-slate-500">Score auto-advances to next game at 11 pts (2-pt lead rule)</p>
                    </div>
                  ) : (
                    /* ── GENERIC SPORT SCORING PAD (Volleyball, Tug of War, etc.) ── */
                    <div className={`grid grid-cols-2 gap-4 ${!isAuthorized || status === "finished" ? "opacity-50 pointer-events-none" : ""}`}>
                      <button
                        onClick={() => addGoal("home")}
                        className="py-4 bg-emerald-600 hover:bg-emerald-500 text-white rounded-2xl font-bold text-base shadow-lg transition-all active:scale-95"
                      >
                        +1 Point ({activeMatch.homeTeamName})
                      </button>
                      <button
                        onClick={() => addGoal("away")}
                        className="py-4 bg-emerald-600 hover:bg-emerald-500 text-white rounded-2xl font-bold text-base shadow-lg transition-all active:scale-95"
                      >
                        +1 Point ({activeMatch.awayTeamName})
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
