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
  } | null;
}

export default function ScorerLiveConsole() {
  const router = useRouter();
  const [matches, setMatches] = useState<EnrichedMatch[]>([]);
  const [tournamentStatus, setTournamentStatus] = useState<string>("upcoming");
  const [selectedMatchId, setSelectedMatchId] = useState<string>("");
  const [loading, setLoading] = useState(true);
  const [currentUser, setCurrentUser] = useState<{
    email: string;
    role: string;
    name: string;
    sportId?: string;
  } | null>(null);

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
        if (typeof data.tournamentStatus === "string") {
          setTournamentStatus(data.tournamentStatus);
        }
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
    if (currentUser.role === "head") {
      return matches.filter((match) => match.sportId === currentUser.sportId);
    }

    const userEmail = currentUser.email?.toLowerCase().trim();

    return matches.filter((m) => {
      const mEmail = m.assignment?.umpireEmail?.toLowerCase().trim();
      return mEmail === userEmail;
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
    if (currentUser.role === "head") return activeMatch.sportId === currentUser.sportId;

    const matchEmail = activeMatch.assignment?.umpireEmail?.toLowerCase().trim();
    const userEmail = currentUser.email?.toLowerCase().trim();

    return !!(matchEmail && userEmail && matchEmail === userEmail);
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
    badmintonTargetPoints: 21,
    badmintonMaxSets: 3,
    badmintonSets: [] as { home: number; away: number }[],
    currentSetHome: 0,
    currentSetAway: 0,
    ttTargetPoints: 11,
    ttMaxGames: 5,
    ttGames: [] as { home: number; away: number }[],
    currentGameHome: 0,
    currentGameAway: 0,
    footballHalfMinutes: 15,
    footballPeriod: "1st Half",
    basketballMaxQuarters: 4,
    basketballQuarterMinutes: 8,
    basketballQuarter: 1,
    matchSeconds: 1800,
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
  } | null>(null);

  // Background queue runner to send updates sequentially without racing or lagging
  const scheduleScoreSync = (payload: Partial<NonNullable<typeof pendingSyncPayloadRef.current>> & { matchId: string }) => {
    const cur = stateRef.current;
    pendingSyncPayloadRef.current = {
      matchId: payload.matchId,
      status: payload.status ?? cur.status,
      homeScore: payload.homeScore ?? cur.homeScore,
      awayScore: payload.awayScore ?? cur.awayScore,
      wickets: payload.wickets ?? cur.wickets,
      balls: payload.balls ?? cur.balls,
      maxOvers: payload.maxOvers ?? cur.maxOvers,
      innings: payload.innings ?? cur.innings,
      firstInningsScore: payload.firstInningsScore !== undefined ? payload.firstInningsScore : cur.firstInningsScore,
      currentOver: payload.currentOver ?? `${Math.floor((payload.balls ?? cur.balls) / 6)}.${(payload.balls ?? cur.balls) % 6}`,
      battingTeam: payload.battingTeam ?? cur.battingTeam,
      winner: payload.winner !== undefined ? payload.winner : undefined,
      loser: payload.loser !== undefined ? payload.loser : undefined,
      recentEvents: payload.recentEvents ?? cur.events.slice(0, 10),
      scoreNote: payload.scoreNote ?? cur.scoreNote,
      badmintonTargetPoints: payload.badmintonTargetPoints ?? cur.badmintonTargetPoints,
      badmintonMaxSets: payload.badmintonMaxSets ?? cur.badmintonMaxSets,
      badmintonSets: payload.badmintonSets ?? cur.badmintonSets,
      currentSetHome: payload.currentSetHome ?? cur.currentSetHome,
      currentSetAway: payload.currentSetAway ?? cur.currentSetAway,
      ttTargetPoints: payload.ttTargetPoints ?? cur.ttTargetPoints,
      ttMaxGames: payload.ttMaxGames ?? cur.ttMaxGames,
      ttGames: payload.ttGames ?? cur.ttGames,
      currentGameHome: payload.currentGameHome ?? cur.currentGameHome,
      currentGameAway: payload.currentGameAway ?? cur.currentGameAway,
      footballHalfMinutes: payload.footballHalfMinutes ?? cur.footballHalfMinutes,
      footballPeriod: payload.footballPeriod ?? cur.footballPeriod,
      basketballMaxQuarters: payload.basketballMaxQuarters ?? cur.basketballMaxQuarters,
      basketballQuarterMinutes: payload.basketballQuarterMinutes ?? cur.basketballQuarterMinutes,
      basketballQuarter: payload.basketballQuarter ?? cur.basketballQuarter,
      matchSeconds: payload.matchSeconds ?? cur.matchSeconds,
    };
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

  // Basketball: quarter tracking & quarter length
  const [basketballMaxQuarters, setBasketballMaxQuarters] = useState<number>(4);
  const [basketballQuarterMinutes, setBasketballQuarterMinutes] = useState<number>(8);
  const [basketballQuarter, setBasketballQuarter] = useState(1);

  // Football: half duration & period
  const [footballHalfMinutes, setFootballHalfMinutes] = useState<number>(15);
  const [footballPeriod, setFootballPeriod] = useState<string>("1st Half");

  // Badminton: points per set & max sets
  const [badmintonTargetPoints, setBadmintonTargetPoints] = useState<number>(21);
  const [badmintonMaxSets, setBadmintonMaxSets] = useState<number>(3);
  const [badmintonSets, setBadmintonSets] = useState<{ home: number; away: number }[]>([]);
  const [currentSetHome, setCurrentSetHome] = useState(0);
  const [currentSetAway, setCurrentSetAway] = useState(0);

  // Table Tennis: points per game & max games
  const [ttTargetPoints, setTtTargetPoints] = useState<number>(11);
  const [ttMaxGames, setTtMaxGames] = useState<number>(5);
  const [ttGames, setTtGames] = useState<{ home: number; away: number }[]>([]);
  const [currentGameHome, setCurrentGameHome] = useState(0);
  const [currentGameAway, setCurrentGameAway] = useState(0);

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

        const bTarget = live?.badmintonTargetPoints ?? 21;
        const bMaxSets = live?.badmintonMaxSets ?? 3;
        const bSets = live?.badmintonSets ?? [];
        const bSetH = live?.currentSetHome ?? 0;
        const bSetA = live?.currentSetAway ?? 0;

        const ttTarget = live?.ttTargetPoints ?? 11;
        const ttMaxG = live?.ttMaxGames ?? 5;
        const ttG = live?.ttGames ?? [];
        const ttGH = live?.currentGameHome ?? 0;
        const ttGA = live?.currentGameAway ?? 0;

        const fbHalfMins = live?.footballHalfMinutes ?? 15;
        const fbPeriod = live?.footballPeriod ?? "1st Half";

        const bbQuarters = live?.basketballMaxQuarters ?? 4;
        const bbQuarterMins = live?.basketballQuarterMinutes ?? 8;
        const bbQ = live?.basketballQuarter ?? 1;

        const isBB = activeMatch.sportId.toLowerCase().includes("basketball");
        const mSecs = live?.matchSeconds ?? (isBB ? bbQuarterMins * 60 : fbHalfMins * 60);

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
          badmintonTargetPoints: bTarget,
          badmintonMaxSets: bMaxSets,
          badmintonSets: bSets,
          currentSetHome: bSetH,
          currentSetAway: bSetA,
          ttTargetPoints: ttTarget,
          ttMaxGames: ttMaxG,
          ttGames: ttG,
          currentGameHome: ttGH,
          currentGameAway: ttGA,
          footballHalfMinutes: fbHalfMins,
          footballPeriod: fbPeriod,
          basketballMaxQuarters: bbQuarters,
          basketballQuarterMinutes: bbQuarterMins,
          basketballQuarter: bbQ,
          matchSeconds: mSecs,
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

        setBadmintonTargetPoints(bTarget);
        setBadmintonMaxSets(bMaxSets);
        setBadmintonSets(bSets);
        setCurrentSetHome(bSetH);
        setCurrentSetAway(bSetA);

        setTtTargetPoints(ttTarget);
        setTtMaxGames(ttMaxG);
        setTtGames(ttG);
        setCurrentGameHome(ttGH);
        setCurrentGameAway(ttGA);

        setFootballHalfMinutes(fbHalfMins);
        setFootballPeriod(fbPeriod);

        setBasketballMaxQuarters(bbQuarters);
        setBasketballQuarterMinutes(bbQuarterMins);
        setBasketballQuarter(bbQ);
        if (isDifferentMatch) {
          setMatchSeconds(mSecs);
        }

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

  // Sport manual configuration setters with live sync
  const changeBadmintonTargetPoints = (pts: number) => {
    setBadmintonTargetPoints(pts);
    stateRef.current.badmintonTargetPoints = pts;
    if (activeMatch) {
      scheduleScoreSync({ matchId: activeMatch.id, badmintonTargetPoints: pts });
    }
  };

  const changeBadmintonMaxSets = (sets: number) => {
    setBadmintonMaxSets(sets);
    stateRef.current.badmintonMaxSets = sets;
    if (activeMatch) {
      scheduleScoreSync({ matchId: activeMatch.id, badmintonMaxSets: sets });
    }
  };

  const changeTtTargetPoints = (pts: number) => {
    setTtTargetPoints(pts);
    stateRef.current.ttTargetPoints = pts;
    if (activeMatch) {
      scheduleScoreSync({ matchId: activeMatch.id, ttTargetPoints: pts });
    }
  };

  const changeTtMaxGames = (games: number) => {
    setTtMaxGames(games);
    stateRef.current.ttMaxGames = games;
    if (activeMatch) {
      scheduleScoreSync({ matchId: activeMatch.id, ttMaxGames: games });
    }
  };

  const changeFootballHalfMinutes = (mins: number) => {
    setFootballHalfMinutes(mins);
    setMatchSeconds(mins * 60);
    stateRef.current.footballHalfMinutes = mins;
    stateRef.current.matchSeconds = mins * 60;
    if (activeMatch) {
      scheduleScoreSync({ matchId: activeMatch.id, footballHalfMinutes: mins, matchSeconds: mins * 60 });
    }
  };

  const changeFootballPeriod = (period: string) => {
    setFootballPeriod(period);
    stateRef.current.footballPeriod = period;
    const desc = `Period changed to ${period}`;
    const nextEvents = [desc, ...events];
    setEvents(nextEvents);
    stateRef.current.events = nextEvents;
    if (activeMatch) {
      scheduleScoreSync({
        matchId: activeMatch.id,
        footballPeriod: period,
        recentEvents: nextEvents.slice(0, 10),
        scoreNote: `${period} (${footballHalfMinutes}m)`,
      });
    }
  };

  const changeBasketballMaxQuarters = (quarters: number) => {
    setBasketballMaxQuarters(quarters);
    stateRef.current.basketballMaxQuarters = quarters;
    if (activeMatch) {
      scheduleScoreSync({ matchId: activeMatch.id, basketballMaxQuarters: quarters });
    }
  };

  const changeBasketballQuarterMinutes = (mins: number) => {
    setBasketballQuarterMinutes(mins);
    setMatchSeconds(mins * 60);
    stateRef.current.basketballQuarterMinutes = mins;
    stateRef.current.matchSeconds = mins * 60;
    if (activeMatch) {
      scheduleScoreSync({ matchId: activeMatch.id, basketballQuarterMinutes: mins, matchSeconds: mins * 60 });
    }
  };

  const changeBasketballQuarter = (q: number) => {
    setBasketballQuarter(q);
    stateRef.current.basketballQuarter = q;
    const desc = `Quarter changed to Q${q}`;
    const nextEvents = [desc, ...events];
    setEvents(nextEvents);
    stateRef.current.events = nextEvents;
    if (activeMatch) {
      scheduleScoreSync({
        matchId: activeMatch.id,
        basketballQuarter: q,
        recentEvents: nextEvents.slice(0, 10),
        scoreNote: `Quarter ${q} of ${basketballMaxQuarters}`,
      });
    }
  };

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
        badmintonTargetPoints: stateRef.current.badmintonTargetPoints,
        badmintonMaxSets: stateRef.current.badmintonMaxSets,
        badmintonSets: [],
        currentSetHome: 0,
        currentSetAway: 0,
        ttTargetPoints: stateRef.current.ttTargetPoints,
        ttMaxGames: stateRef.current.ttMaxGames,
        ttGames: [],
        currentGameHome: 0,
        currentGameAway: 0,
        footballHalfMinutes: stateRef.current.footballHalfMinutes,
        footballPeriod: "1st Half",
        basketballMaxQuarters: stateRef.current.basketballMaxQuarters,
        basketballQuarterMinutes: stateRef.current.basketballQuarterMinutes,
        basketballQuarter: 1,
        matchSeconds: isBasketball ? stateRef.current.basketballQuarterMinutes * 60 : stateRef.current.footballHalfMinutes * 60,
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
      setBadmintonSets([]);
      setCurrentSetHome(0);
      setCurrentSetAway(0);
      setTtGames([]);
      setCurrentGameHome(0);
      setCurrentGameAway(0);
      setFootballPeriod("1st Half");
      setBasketballQuarter(1);
      setTimerRunning(false);
      setMatchSeconds(isBasketball ? basketballQuarterMinutes * 60 : footballHalfMinutes * 60);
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
    const desc = `${label || "Score correction"}: ${teamName} ${delta > 0 ? `+${delta}` : delta} (${nextHome} - ${nextAway})`;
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
    <div className="min-h-screen bg-slate-950 text-slate-100 pb-20 overflow-x-hidden">
      {/* Top Header */}
      <div className="border-b border-slate-800 bg-slate-900/90 backdrop-blur-md sticky top-0 z-30">
        <div className="max-w-7xl mx-auto px-3 sm:px-6 py-3 sm:py-4 flex flex-wrap items-center justify-between gap-3 sm:gap-4">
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
                  {currentUser?.role === "head" ? "SPORT HEAD & SCORER PANEL" : "UMPIRE & SCORER PANEL"}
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
            {currentUser?.role === "head" && (
              <Link
                href="/head"
                className="px-3.5 py-2 rounded-xl text-xs font-bold bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 hover:bg-emerald-500/30 transition-all"
              >
                Sports Head Portal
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

      <main className="max-w-7xl mx-auto px-3 sm:px-6 py-5 sm:py-8 w-full min-w-0">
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

        {/* If official has no eligible matches */}
        {displayedMatches.length === 0 ? (
          <div className="p-12 text-center bg-slate-900/90 border border-slate-800 rounded-3xl max-w-xl mx-auto shadow-2xl space-y-4">
            <div className="w-16 h-16 rounded-2xl bg-slate-800 text-3xl flex items-center justify-center mx-auto shadow-inner">
              {tournamentStatus !== "live" && currentUser?.role !== "admin" ? "⏳" : "🛡️"}
            </div>
            <h2 className="text-xl font-black text-white">
              {tournamentStatus !== "live" && currentUser?.role !== "admin"
                ? "Tournament Matches Coming Soon"
                : currentUser?.role === "head"
                  ? "No Matches for Your Sport Yet"
                  : "No Match Currently Assigned"}
            </h2>
            <p className="text-sm text-slate-400 leading-relaxed">
              You are signed in as <strong className="text-amber-300">{currentUser?.name}</strong> (<span className="text-slate-300">{currentUser?.email}</span>).
              {tournamentStatus !== "live" && currentUser?.role !== "admin"
                ? currentUser?.role === "head"
                  ? " The tournament has not been published live yet. As soon as the tournament goes live, all scheduled fixtures for your sport will appear here in your scorer panel."
                  : " The tournament has not been published live yet. As soon as the tournament goes live, your assigned fixtures will appear here."
                : currentUser?.role === "head"
                  ? " Scheduled matches for your sport will appear here. As the sport head, you can officiate every fixture in your sport."
                  : " The DCS Sports Society Admin has not assigned an active match to your umpire account yet."}
            </p>
            {currentUser?.role === "head" && (
              <div className="pt-2 flex flex-wrap justify-center gap-3">
                <Link
                  href="/head"
                  className="px-4 py-2 rounded-xl bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 hover:bg-emerald-500/30 font-bold text-xs transition-all"
                >
                  Open Sports Head Portal
                </Link>
                <Link
                  href="/"
                  className="px-4 py-2 rounded-xl bg-slate-800 text-slate-300 border border-slate-700 hover:bg-slate-700 font-bold text-xs transition-all"
                >
                  Back to Home
                </Link>
              </div>
            )}
            {currentUser?.role !== "head" && tournamentStatus === "live" && (
              <p className="text-xs text-slate-500">
                As soon as the Head Admin assigns you to officiate a fixture in the Admin Panel, your live court scoring console will appear here instantly.
              </p>
            )}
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
            <div className="bg-slate-900/70 p-3 sm:p-4 rounded-2xl sm:rounded-3xl border border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4 min-w-0 w-full">
              <div className="min-w-0 w-full flex-1">
                <span className="text-xs font-bold uppercase tracking-wider text-slate-400 block mb-2">
                  Your Officiating Fixtures ({displayedMatches.length})
                </span>
                <div className="flex gap-2 overflow-x-auto pb-2 scrollbar-none max-w-full">
                  {displayedMatches.map((m) => {
                    const isSelected = m.id === selectedMatchId;
                    return (
                      <button
                        key={m.id}
                        onClick={() => setSelectedMatchId(m.id)}
                        className={`shrink-0 whitespace-nowrap px-3.5 py-2 rounded-2xl border text-xs font-bold transition-all text-left flex items-center gap-2 ${isSelected
                          ? "bg-slate-800 border-emerald-400 ring-2 ring-emerald-400/40 text-white shadow-lg"
                          : "bg-slate-950 border-slate-800 text-slate-400 hover:text-white"
                          }`}
                      >
                        <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: m.sportColor || "#1A6FBF" }} />
                        <span>{m.sportName}:</span>
                        <span>{m.homeTeamName} vs {m.awayTeamName}</span>
                        {m.status === "live" && <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-ping shrink-0" />}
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
                <div className="bg-slate-900 border border-slate-800 rounded-2xl sm:rounded-3xl p-4 sm:p-8 shadow-2xl relative overflow-hidden min-w-0">
                  <div className="flex flex-wrap items-center justify-between gap-3 sm:gap-4 mb-6 border-b border-slate-800/80 pb-4">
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
                    <div className="flex flex-wrap items-center gap-2">
                      {status === "scheduled" ? (
                        <span className="px-3 py-1.5 rounded-xl bg-sky-500 text-slate-950 text-xs font-black">
                          Scheduled
                        </span>
                      ) : status === "live" ? (
                        <button
                          type="button"
                          onClick={() => toggleStatus("scheduled")}
                          disabled={!isAuthorized || syncing}
                          className="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-amber-300 border border-amber-500/40 text-xs font-bold transition-all disabled:cursor-not-allowed disabled:opacity-50"
                        >
                          ⏸ Unlive (Set Scheduled)
                        </button>
                      ) : (
                        <span className="px-3 py-1.5 rounded-xl bg-slate-800 text-slate-400 text-xs font-bold">
                          Match locked · Finished
                        </span>
                      )}
                      <button
                        onClick={() => toggleStatus("live")}
                        disabled={status !== "scheduled"}
                        className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 ${status === "live"
                          ? "bg-emerald-500 text-slate-950 ring-2 ring-emerald-400/50 shadow-lg shadow-emerald-500/20 font-black"
                          : "bg-slate-800 text-slate-400 hover:text-white disabled:cursor-not-allowed disabled:opacity-50"
                          }`}
                      >
                        <span className="w-2 h-2 rounded-full bg-emerald-400 animate-ping" />
                        Mark LIVE
                      </button>
                      <button
                        onClick={() => setShowFinishModal(true)}
                        disabled={status === "finished"}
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

                  {/* Badminton Configuration & Clock Bar */}
                  {isBadminton && (
                    <div className="mb-6 p-4 rounded-2xl bg-slate-950 border border-slate-800 flex flex-wrap items-center justify-between gap-4">
                      <div className="flex flex-wrap items-center gap-3">
                        <div className="flex items-center gap-2">
                          <span className="text-xs font-bold uppercase tracking-wider text-slate-400">
                            Points per Set:
                          </span>
                          <select
                            value={badmintonTargetPoints}
                            onChange={(e) => changeBadmintonTargetPoints(Number(e.target.value))}
                            disabled={!isAuthorized || status === "finished"}
                            className="h-9 px-3 bg-slate-900 border border-slate-700 rounded-xl text-xs font-bold text-amber-300 focus:outline-none"
                          >
                            {[11, 15, 21, 25, 30].map(p => (
                              <option key={p} value={p}>{p} Points {p === 21 ? "(Official BWF)" : ""}</option>
                            ))}
                          </select>
                        </div>

                        <div className="flex items-center gap-2">
                          <span className="text-xs font-bold uppercase tracking-wider text-slate-400">
                            Match Sets:
                          </span>
                          <select
                            value={badmintonMaxSets}
                            onChange={(e) => changeBadmintonMaxSets(Number(e.target.value))}
                            disabled={!isAuthorized || status === "finished"}
                            className="h-9 px-3 bg-slate-900 border border-slate-700 rounded-xl text-xs font-bold text-emerald-300 focus:outline-none"
                          >
                            <option value={1}>1 Set (Sudden Death)</option>
                            <option value={3}>Best of 3 Sets</option>
                            <option value={5}>Best of 5 Sets</option>
                          </select>
                        </div>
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
                          onClick={() => { setTimerRunning(false); setMatchSeconds(1200); }}
                          className="px-2.5 py-1 rounded-xl text-xs bg-slate-800 text-slate-400 hover:text-white"
                        >
                          Reset
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Table Tennis Configuration & Clock Bar */}
                  {isTableTennis && (
                    <div className="mb-6 p-4 rounded-2xl bg-slate-950 border border-slate-800 flex flex-wrap items-center justify-between gap-4">
                      <div className="flex flex-wrap items-center gap-3">
                        <div className="flex items-center gap-2">
                          <span className="text-xs font-bold uppercase tracking-wider text-slate-400">
                            Points per Game:
                          </span>
                          <select
                            value={ttTargetPoints}
                            onChange={(e) => changeTtTargetPoints(Number(e.target.value))}
                            disabled={!isAuthorized || status === "finished"}
                            className="h-9 px-3 bg-slate-900 border border-slate-700 rounded-xl text-xs font-bold text-amber-300 focus:outline-none"
                          >
                            {[7, 11, 15, 21].map(p => (
                              <option key={p} value={p}>{p} Points {p === 11 ? "(ITTF Standard)" : ""}</option>
                            ))}
                          </select>
                        </div>

                        <div className="flex items-center gap-2">
                          <span className="text-xs font-bold uppercase tracking-wider text-slate-400">
                            Total Games:
                          </span>
                          <select
                            value={ttMaxGames}
                            onChange={(e) => changeTtMaxGames(Number(e.target.value))}
                            disabled={!isAuthorized || status === "finished"}
                            className="h-9 px-3 bg-slate-900 border border-slate-700 rounded-xl text-xs font-bold text-emerald-300 focus:outline-none"
                          >
                            <option value={1}>1 Game (Single)</option>
                            <option value={3}>Best of 3 Games</option>
                            <option value={5}>Best of 5 Games</option>
                            <option value={7}>Best of 7 Games</option>
                          </select>
                        </div>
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
                          onClick={() => { setTimerRunning(false); setMatchSeconds(900); }}
                          className="px-2.5 py-1 rounded-xl text-xs bg-slate-800 text-slate-400 hover:text-white"
                        >
                          Reset
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Football Configuration & Clock Bar */}
                  {isFootball && (
                    <div className="mb-6 p-4 rounded-2xl bg-slate-950 border border-slate-800 flex flex-wrap items-center justify-between gap-4">
                      <div className="flex flex-wrap items-center gap-3">
                        <div className="flex items-center gap-2">
                          <span className="text-xs font-bold uppercase tracking-wider text-slate-400">
                            Half Duration:
                          </span>
                          <select
                            value={footballHalfMinutes}
                            onChange={(e) => changeFootballHalfMinutes(Number(e.target.value))}
                            disabled={!isAuthorized || status === "finished"}
                            className="h-9 px-3 bg-slate-900 border border-slate-700 rounded-xl text-xs font-bold text-amber-300 focus:outline-none"
                          >
                            {[10, 15, 20, 25, 30, 45].map(m => (
                              <option key={m} value={m}>{m} Mins / Half {m === 15 ? "(Gala Standard)" : m === 45 ? "(Full 90m)" : ""}</option>
                            ))}
                          </select>
                        </div>

                        <div className="flex items-center gap-2">
                          <span className="text-xs font-bold uppercase tracking-wider text-slate-400">
                            Period:
                          </span>
                          <div className="flex flex-wrap gap-1">
                            {["1st Half", "Halftime", "2nd Half", "Extra Time", "Penalties"].map(p => (
                              <button
                                key={p}
                                onClick={() => changeFootballPeriod(p)}
                                disabled={!isAuthorized || status === "finished"}
                                className={`px-2.5 py-1.5 rounded-lg text-xs font-bold transition ${footballPeriod === p ? "bg-amber-400 text-slate-950 shadow" : "bg-slate-800 text-slate-400 hover:text-white"}`}
                              >
                                {p}
                              </button>
                            ))}
                          </div>
                        </div>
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
                          onClick={() => { setTimerRunning(false); setMatchSeconds(footballHalfMinutes * 60); }}
                          className="px-2.5 py-1 rounded-xl text-xs bg-slate-800 text-slate-400 hover:text-white"
                        >
                          Reset ({footballHalfMinutes}m)
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Basketball Configuration & Clock Bar */}
                  {isBasketball && (
                    <div className="mb-6 p-4 rounded-2xl bg-slate-950 border border-slate-800 flex flex-wrap items-center justify-between gap-4">
                      <div className="flex flex-wrap items-center gap-3">
                        <div className="flex items-center gap-2">
                          <span className="text-xs font-bold uppercase tracking-wider text-slate-400">
                            Total Quarters:
                          </span>
                          <select
                            value={basketballMaxQuarters}
                            onChange={(e) => changeBasketballMaxQuarters(Number(e.target.value))}
                            disabled={!isAuthorized || status === "finished"}
                            className="h-9 px-3 bg-slate-900 border border-slate-700 rounded-xl text-xs font-bold text-amber-300 focus:outline-none"
                          >
                            <option value={2}>2 Quarters (Halves)</option>
                            <option value={4}>4 Quarters (Standard)</option>
                          </select>
                        </div>

                        <div className="flex items-center gap-2">
                          <span className="text-xs font-bold uppercase tracking-wider text-slate-400">
                            Quarter Length:
                          </span>
                          <select
                            value={basketballQuarterMinutes}
                            onChange={(e) => changeBasketballQuarterMinutes(Number(e.target.value))}
                            disabled={!isAuthorized || status === "finished"}
                            className="h-9 px-3 bg-slate-900 border border-slate-700 rounded-xl text-xs font-bold text-emerald-300 focus:outline-none"
                          >
                            {[5, 6, 8, 10, 12].map(m => (
                              <option key={m} value={m}>{m} Mins {m === 8 ? "(Standard)" : ""}</option>
                            ))}
                          </select>
                        </div>

                        <div className="flex items-center gap-1 ml-2">
                          {Array.from({ length: basketballMaxQuarters }, (_, i) => i + 1).map(q => (
                            <button
                              key={q}
                              onClick={() => changeBasketballQuarter(q)}
                              disabled={!isAuthorized || status === "finished"}
                              className={`w-8 h-8 rounded-lg text-xs font-bold transition ${basketballQuarter === q ? "bg-amber-400 text-slate-950" : "bg-slate-800 text-slate-400 hover:text-white"}`}
                            >
                              Q{q}
                            </button>
                          ))}
                        </div>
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
                          onClick={() => { setTimerRunning(false); setMatchSeconds(basketballQuarterMinutes * 60); }}
                          className="px-2.5 py-1 rounded-xl text-xs bg-slate-800 text-slate-400 hover:text-white"
                        >
                          Reset ({basketballQuarterMinutes}m)
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Generic Timed Sports (Volleyball, etc.) */}
                  {!isCricket && !isBadminton && !isTableTennis && !isFootball && !isBasketball && (
                    <div className="mb-6 p-4 rounded-2xl bg-slate-950 border border-slate-800 flex flex-wrap items-center justify-between gap-4">
                      <div className="flex items-center gap-3">
                        <span className="text-xs font-bold uppercase tracking-wider text-slate-400">
                          Court Match Clock:
                        </span>
                        <span className="text-xs text-slate-300 font-mono">20 Mins Standard</span>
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
                          onClick={() => { setTimerRunning(false); setMatchSeconds(1200); }}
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
                          disabled={syncing || status === "finished"}
                          title={status === "finished" ? "A finished match cannot be reset." : "Reset match status & scores back to initial 0-0 stage"}
                          className="rounded-full border border-red-500/40 bg-red-500/10 px-3 py-1 text-xs font-bold text-red-300 hover:bg-red-500/20 disabled:cursor-not-allowed disabled:opacity-50 flex items-center gap-1.5"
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
                      <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                        <span className="text-xs font-bold uppercase tracking-wider text-amber-400">
                          Set {badmintonSets.length + 1} of {badmintonMaxSets} ({Math.ceil(badmintonMaxSets / 2)} to win)
                        </span>
                        <span className="text-xs text-slate-400">
                          {badmintonTargetPoints} points per set (2-point lead rule)
                        </span>
                      </div>

                      {badmintonSets.length > 0 && (
                        <div className="flex flex-wrap gap-2 mb-3">
                          {badmintonSets.map((s, i) => (
                            <span key={i} className={`px-2.5 py-1 rounded-lg text-xs font-bold border ${
                              s.home > s.away ? "bg-emerald-950 border-emerald-700 text-emerald-300" :
                              s.away > s.home ? "bg-red-950 border-red-700 text-red-300" :
                              "bg-slate-800 border-slate-700 text-slate-300"
                            }`}>
                              Set {i + 1}: {s.home}–{s.away} ({s.home > s.away ? activeMatch.homeTeamName : activeMatch.awayTeamName})
                            </span>
                          ))}
                        </div>
                      )}

                      <div className="p-4 bg-slate-950 rounded-2xl border border-slate-800 text-center mb-2">
                        <span className="text-4xl font-black text-amber-300 font-mono tracking-wider">
                          {currentSetHome} – {currentSetAway}
                        </span>
                        <p className="text-xs text-slate-400 mt-1 font-semibold">
                          Current Set #{badmintonSets.length + 1} Points (First to {badmintonTargetPoints} by 2)
                        </p>
                      </div>

                      <div className="grid grid-cols-2 gap-4">
                        <button onClick={() => {
                          const next = currentSetHome + 1;
                          setCurrentSetHome(next);
                          stateRef.current.currentSetHome = next;
                          const totalHome = homeScore + 1;
                          setHomeScore(totalHome);
                          stateRef.current.homeScore = totalHome;
                          const desc = `🏸 Point: ${activeMatch.homeTeamName} (Set ${badmintonSets.length + 1}: ${next}–${currentSetAway})`;
                          const nextEvents = [desc, ...events];
                          setEvents(nextEvents);
                          stateRef.current.events = nextEvents;

                          if (next >= badmintonTargetPoints && next - currentSetAway >= 2) {
                            const newSets = [...badmintonSets, { home: next, away: currentSetAway }];
                            setBadmintonSets(newSets);
                            stateRef.current.badmintonSets = newSets;
                            setCurrentSetHome(0);
                            setCurrentSetAway(0);
                            stateRef.current.currentSetHome = 0;
                            stateRef.current.currentSetAway = 0;

                            const setsWonHome = newSets.filter(s => s.home > s.away).length;
                            const setsWonAway = newSets.filter(s => s.away > s.home).length;
                            const requiredSets = Math.ceil(badmintonMaxSets / 2);

                            if (setsWonHome >= requiredSets) {
                              const winReason = `${activeMatch.homeTeamName} won the match by ${setsWonHome}–${setsWonAway} sets!`;
                              const finishDesc = `🏆 MATCH FINISHED: ${winReason}`;
                              const allEvents = [finishDesc, desc, ...nextEvents];
                              setStatus("finished");
                              setScoreNote(winReason);
                              setEvents(allEvents);
                              setToast(`🏆 Match Finished! ${winReason}`);
                              scheduleScoreSync({
                                matchId: activeMatch.id,
                                status: "finished",
                                homeScore: totalHome,
                                awayScore: awayScore,
                                currentSetHome: 0,
                                currentSetAway: 0,
                                badmintonSets: newSets,
                                winner: activeMatch.homeTeamId || activeMatch.homeTeamName,
                                loser: activeMatch.awayTeamId || activeMatch.awayTeamName,
                                recentEvents: allEvents.slice(0, 10),
                                scoreNote: winReason,
                              });
                              return;
                            }

                            const setDesc = `Set ${newSets.length} won by ${activeMatch.homeTeamName}! (${setsWonHome}–${setsWonAway} sets)`;
                            scheduleScoreSync({
                              matchId: activeMatch.id,
                              status: "live",
                              homeScore: totalHome,
                              awayScore: awayScore,
                              currentSetHome: 0,
                              currentSetAway: 0,
                              badmintonSets: newSets,
                              recentEvents: [setDesc, ...nextEvents].slice(0, 10),
                              scoreNote: `${setsWonHome}–${setsWonAway} sets (${newSets.map(s => `${s.home}-${s.away}`).join(", ")})`,
                            });
                          } else {
                            scheduleScoreSync({
                              matchId: activeMatch.id,
                              status: "live",
                              homeScore: totalHome,
                              awayScore: awayScore,
                              currentSetHome: next,
                              currentSetAway: currentSetAway,
                              recentEvents: nextEvents.slice(0, 10),
                            });
                          }
                        }}
                          className="py-4 bg-emerald-700 hover:bg-emerald-600 text-white rounded-2xl font-bold text-sm active:scale-95 transition-all shadow-lg flex items-center justify-center gap-2">
                          <span>🏸</span>
                          <span>Point: {activeMatch.homeTeamName}</span>
                        </button>

                        <button onClick={() => {
                          const next = currentSetAway + 1;
                          setCurrentSetAway(next);
                          stateRef.current.currentSetAway = next;
                          const totalAway = awayScore + 1;
                          setAwayScore(totalAway);
                          stateRef.current.awayScore = totalAway;
                          const desc = `🏸 Point: ${activeMatch.awayTeamName} (Set ${badmintonSets.length + 1}: ${currentSetHome}–${next})`;
                          const nextEvents = [desc, ...events];
                          setEvents(nextEvents);
                          stateRef.current.events = nextEvents;

                          if (next >= badmintonTargetPoints && next - currentSetHome >= 2) {
                            const newSets = [...badmintonSets, { home: currentSetHome, away: next }];
                            setBadmintonSets(newSets);
                            stateRef.current.badmintonSets = newSets;
                            setCurrentSetHome(0);
                            setCurrentSetAway(0);
                            stateRef.current.currentSetHome = 0;
                            stateRef.current.currentSetAway = 0;

                            const setsWonHome = newSets.filter(s => s.home > s.away).length;
                            const setsWonAway = newSets.filter(s => s.away > s.home).length;
                            const requiredSets = Math.ceil(badmintonMaxSets / 2);

                            if (setsWonAway >= requiredSets) {
                              const winReason = `${activeMatch.awayTeamName} won the match by ${setsWonAway}–${setsWonHome} sets!`;
                              const finishDesc = `🏆 MATCH FINISHED: ${winReason}`;
                              const allEvents = [finishDesc, desc, ...nextEvents];
                              setStatus("finished");
                              setScoreNote(winReason);
                              setEvents(allEvents);
                              setToast(`🏆 Match Finished! ${winReason}`);
                              scheduleScoreSync({
                                matchId: activeMatch.id,
                                status: "finished",
                                homeScore: homeScore,
                                awayScore: totalAway,
                                currentSetHome: 0,
                                currentSetAway: 0,
                                badmintonSets: newSets,
                                winner: activeMatch.awayTeamId || activeMatch.awayTeamName,
                                loser: activeMatch.homeTeamId || activeMatch.homeTeamName,
                                recentEvents: allEvents.slice(0, 10),
                                scoreNote: winReason,
                              });
                              return;
                            }

                            const setDesc = `Set ${newSets.length} won by ${activeMatch.awayTeamName}! (${setsWonHome}–${setsWonAway} sets)`;
                            scheduleScoreSync({
                              matchId: activeMatch.id,
                              status: "live",
                              homeScore: homeScore,
                              awayScore: totalAway,
                              currentSetHome: 0,
                              currentSetAway: 0,
                              badmintonSets: newSets,
                              recentEvents: [setDesc, ...nextEvents].slice(0, 10),
                              scoreNote: `${setsWonHome}–${setsWonAway} sets (${newSets.map(s => `${s.home}-${s.away}`).join(", ")})`,
                            });
                          } else {
                            scheduleScoreSync({
                              matchId: activeMatch.id,
                              status: "live",
                              homeScore: homeScore,
                              awayScore: totalAway,
                              currentSetHome: currentSetHome,
                              currentSetAway: next,
                              recentEvents: nextEvents.slice(0, 10),
                            });
                          }
                        }}
                          className="py-4 bg-emerald-700 hover:bg-emerald-600 text-white rounded-2xl font-bold text-sm active:scale-95 transition-all shadow-lg flex items-center justify-center gap-2">
                          <span>🏸</span>
                          <span>Point: {activeMatch.awayTeamName}</span>
                        </button>
                      </div>

                      {/* Point Corrections and Set Undo */}
                      <div className="flex flex-wrap gap-2 pt-2 border-t border-slate-800">
                        {currentSetHome > 0 && (
                          <button
                            onClick={() => {
                              const next = currentSetHome - 1;
                              setCurrentSetHome(next);
                              stateRef.current.currentSetHome = next;
                              const totalHome = Math.max(0, homeScore - 1);
                              setHomeScore(totalHome);
                              stateRef.current.homeScore = totalHome;
                              const desc = `Correction: -1 Pt (${activeMatch.homeTeamName})`;
                              const nextEvents = [desc, ...events];
                              setEvents(nextEvents);
                              scheduleScoreSync({
                                matchId: activeMatch.id,
                                homeScore: totalHome,
                                currentSetHome: next,
                                recentEvents: nextEvents.slice(0, 10),
                              });
                            }}
                            className="px-3 py-1.5 bg-red-900/50 hover:bg-red-800/60 text-red-300 rounded-xl text-xs font-semibold border border-red-800/40"
                          >
                            -{activeMatch.homeTeamName} 1 Pt
                          </button>
                        )}
                        {currentSetAway > 0 && (
                          <button
                            onClick={() => {
                              const next = currentSetAway - 1;
                              setCurrentSetAway(next);
                              stateRef.current.currentSetAway = next;
                              const totalAway = Math.max(0, awayScore - 1);
                              setAwayScore(totalAway);
                              stateRef.current.awayScore = totalAway;
                              const desc = `Correction: -1 Pt (${activeMatch.awayTeamName})`;
                              const nextEvents = [desc, ...events];
                              setEvents(nextEvents);
                              scheduleScoreSync({
                                matchId: activeMatch.id,
                                awayScore: totalAway,
                                currentSetAway: next,
                                recentEvents: nextEvents.slice(0, 10),
                              });
                            }}
                            className="px-3 py-1.5 bg-red-900/50 hover:bg-red-800/60 text-red-300 rounded-xl text-xs font-semibold border border-red-800/40"
                          >
                            -{activeMatch.awayTeamName} 1 Pt
                          </button>
                        )}
                        {badmintonSets.length > 0 && (
                          <button
                            onClick={() => {
                              const lastSet = badmintonSets[badmintonSets.length - 1];
                              const newSets = badmintonSets.slice(0, -1);
                              setBadmintonSets(newSets);
                              stateRef.current.badmintonSets = newSets;
                              setCurrentSetHome(lastSet.home);
                              setCurrentSetAway(lastSet.away);
                              stateRef.current.currentSetHome = lastSet.home;
                              stateRef.current.currentSetAway = lastSet.away;
                              const desc = `Reopened Set ${badmintonSets.length} (${lastSet.home}–${lastSet.away})`;
                              const nextEvents = [desc, ...events];
                              setEvents(nextEvents);
                              scheduleScoreSync({
                                matchId: activeMatch.id,
                                badmintonSets: newSets,
                                currentSetHome: lastSet.home,
                                currentSetAway: lastSet.away,
                                recentEvents: nextEvents.slice(0, 10),
                              });
                            }}
                            className="px-3 py-1.5 bg-amber-500/20 hover:bg-amber-500/30 text-amber-300 rounded-xl text-xs font-semibold border border-amber-500/40 ml-auto"
                          >
                            ↩ Reopen Set {badmintonSets.length}
                          </button>
                        )}
                      </div>
                    </div>
                  ) : isTableTennis ? (
                    /* ── TABLE TENNIS SCORING PAD ── */
                    <div className={`space-y-4 ${!isAuthorized || status === "finished" ? "opacity-50 pointer-events-none" : ""}`}>
                      <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                        <span className="text-xs font-bold uppercase tracking-wider text-amber-400">
                          Game {ttGames.length + 1} of {ttMaxGames} ({Math.ceil(ttMaxGames / 2)} to win)
                        </span>
                        <span className="text-xs text-slate-400">
                          {ttTargetPoints} points per game (2-point lead rule)
                        </span>
                      </div>

                      {ttGames.length > 0 && (
                        <div className="flex flex-wrap gap-2 mb-3">
                          {ttGames.map((g, i) => (
                            <span key={i} className={`px-2.5 py-1 rounded-lg text-xs font-bold border ${
                              g.home > g.away ? "bg-emerald-950 border-emerald-700 text-emerald-300" :
                              g.away > g.home ? "bg-red-950 border-red-700 text-red-300" :
                              "bg-slate-800 border-slate-700 text-slate-300"
                            }`}>
                              G{i + 1}: {g.home}–{g.away} ({g.home > g.away ? activeMatch.homeTeamName : activeMatch.awayTeamName})
                            </span>
                          ))}
                        </div>
                      )}

                      <div className="p-4 bg-slate-950 rounded-2xl border border-slate-800 text-center mb-2">
                        <span className="text-4xl font-black text-amber-300 font-mono tracking-wider">
                          {currentGameHome} – {currentGameAway}
                        </span>
                        <p className="text-xs text-slate-400 mt-1 font-semibold">
                          Current Game #{ttGames.length + 1} Points (First to {ttTargetPoints} by 2)
                        </p>
                      </div>

                      <div className="grid grid-cols-2 gap-4">
                        <button onClick={() => {
                          const next = currentGameHome + 1;
                          setCurrentGameHome(next);
                          stateRef.current.currentGameHome = next;
                          const totalHome = homeScore + 1;
                          setHomeScore(totalHome);
                          stateRef.current.homeScore = totalHome;
                          const desc = `🏓 Point: ${activeMatch.homeTeamName} (Game ${ttGames.length + 1}: ${next}–${currentGameAway})`;
                          const nextEvents = [desc, ...events];
                          setEvents(nextEvents);
                          stateRef.current.events = nextEvents;

                          if (next >= ttTargetPoints && next - currentGameAway >= 2) {
                            const newGames = [...ttGames, { home: next, away: currentGameAway }];
                            setTtGames(newGames);
                            stateRef.current.ttGames = newGames;
                            setCurrentGameHome(0);
                            setCurrentGameAway(0);
                            stateRef.current.currentGameHome = 0;
                            stateRef.current.currentGameAway = 0;

                            const gamesWonHome = newGames.filter(g => g.home > g.away).length;
                            const gamesWonAway = newGames.filter(g => g.away > g.home).length;
                            const requiredGames = Math.ceil(ttMaxGames / 2);

                            if (gamesWonHome >= requiredGames) {
                              const winReason = `${activeMatch.homeTeamName} won the match by ${gamesWonHome}–${gamesWonAway} games!`;
                              const finishDesc = `🏆 MATCH FINISHED: ${winReason}`;
                              const allEvents = [finishDesc, desc, ...nextEvents];
                              setStatus("finished");
                              setScoreNote(winReason);
                              setEvents(allEvents);
                              setToast(`🏆 Match Finished! ${winReason}`);
                              scheduleScoreSync({
                                matchId: activeMatch.id,
                                status: "finished",
                                homeScore: totalHome,
                                awayScore: awayScore,
                                currentGameHome: 0,
                                currentGameAway: 0,
                                ttGames: newGames,
                                winner: activeMatch.homeTeamId || activeMatch.homeTeamName,
                                loser: activeMatch.awayTeamId || activeMatch.awayTeamName,
                                recentEvents: allEvents.slice(0, 10),
                                scoreNote: winReason,
                              });
                              return;
                            }

                            const gameDesc = `Game ${newGames.length} won by ${activeMatch.homeTeamName}! (${gamesWonHome}–${gamesWonAway} games)`;
                            scheduleScoreSync({
                              matchId: activeMatch.id,
                              status: "live",
                              homeScore: totalHome,
                              awayScore: awayScore,
                              currentGameHome: 0,
                              currentGameAway: 0,
                              ttGames: newGames,
                              recentEvents: [gameDesc, ...nextEvents].slice(0, 10),
                              scoreNote: `${gamesWonHome}–${gamesWonAway} games (${newGames.map(g => `${g.home}-${g.away}`).join(", ")})`,
                            });
                          } else {
                            scheduleScoreSync({
                              matchId: activeMatch.id,
                              status: "live",
                              homeScore: totalHome,
                              awayScore: awayScore,
                              currentGameHome: next,
                              currentGameAway: currentGameAway,
                              recentEvents: nextEvents.slice(0, 10),
                            });
                          }
                        }}
                          className="py-4 bg-sky-700 hover:bg-sky-600 text-white rounded-2xl font-bold text-sm active:scale-95 transition-all shadow-lg flex items-center justify-center gap-2">
                          <span>🏓</span>
                          <span>Point: {activeMatch.homeTeamName}</span>
                        </button>

                        <button onClick={() => {
                          const next = currentGameAway + 1;
                          setCurrentGameAway(next);
                          stateRef.current.currentGameAway = next;
                          const totalAway = awayScore + 1;
                          setAwayScore(totalAway);
                          stateRef.current.awayScore = totalAway;
                          const desc = `🏓 Point: ${activeMatch.awayTeamName} (Game ${ttGames.length + 1}: ${currentGameHome}–${next})`;
                          const nextEvents = [desc, ...events];
                          setEvents(nextEvents);
                          stateRef.current.events = nextEvents;

                          if (next >= ttTargetPoints && next - currentGameHome >= 2) {
                            const newGames = [...ttGames, { home: currentGameHome, away: next }];
                            setTtGames(newGames);
                            stateRef.current.ttGames = newGames;
                            setCurrentGameHome(0);
                            setCurrentGameAway(0);
                            stateRef.current.currentGameHome = 0;
                            stateRef.current.currentGameAway = 0;

                            const gamesWonHome = newGames.filter(g => g.home > g.away).length;
                            const gamesWonAway = newGames.filter(g => g.away > g.home).length;
                            const requiredGames = Math.ceil(ttMaxGames / 2);

                            if (gamesWonAway >= requiredGames) {
                              const winReason = `${activeMatch.awayTeamName} won the match by ${gamesWonAway}–${gamesWonHome} games!`;
                              const finishDesc = `🏆 MATCH FINISHED: ${winReason}`;
                              const allEvents = [finishDesc, desc, ...nextEvents];
                              setStatus("finished");
                              setScoreNote(winReason);
                              setEvents(allEvents);
                              setToast(`🏆 Match Finished! ${winReason}`);
                              scheduleScoreSync({
                                matchId: activeMatch.id,
                                status: "finished",
                                homeScore: homeScore,
                                awayScore: totalAway,
                                currentGameHome: 0,
                                currentGameAway: 0,
                                ttGames: newGames,
                                winner: activeMatch.awayTeamId || activeMatch.awayTeamName,
                                loser: activeMatch.homeTeamId || activeMatch.homeTeamName,
                                recentEvents: allEvents.slice(0, 10),
                                scoreNote: winReason,
                              });
                              return;
                            }

                            const gameDesc = `Game ${newGames.length} won by ${activeMatch.awayTeamName}! (${gamesWonHome}–${gamesWonAway} games)`;
                            scheduleScoreSync({
                              matchId: activeMatch.id,
                              status: "live",
                              homeScore: homeScore,
                              awayScore: totalAway,
                              currentGameHome: 0,
                              currentGameAway: 0,
                              ttGames: newGames,
                              recentEvents: [gameDesc, ...nextEvents].slice(0, 10),
                              scoreNote: `${gamesWonHome}–${gamesWonAway} games (${newGames.map(g => `${g.home}-${g.away}`).join(", ")})`,
                            });
                          } else {
                            scheduleScoreSync({
                              matchId: activeMatch.id,
                              status: "live",
                              homeScore: homeScore,
                              awayScore: totalAway,
                              currentGameHome: currentGameHome,
                              currentGameAway: next,
                              recentEvents: nextEvents.slice(0, 10),
                            });
                          }
                        }}
                          className="py-4 bg-sky-700 hover:bg-sky-600 text-white rounded-2xl font-bold text-sm active:scale-95 transition-all shadow-lg flex items-center justify-center gap-2">
                          <span>🏓</span>
                          <span>Point: {activeMatch.awayTeamName}</span>
                        </button>
                      </div>

                      {/* Point Corrections and Game Undo */}
                      <div className="flex flex-wrap gap-2 pt-2 border-t border-slate-800">
                        {currentGameHome > 0 && (
                          <button
                            onClick={() => {
                              const next = currentGameHome - 1;
                              setCurrentGameHome(next);
                              stateRef.current.currentGameHome = next;
                              const totalHome = Math.max(0, homeScore - 1);
                              setHomeScore(totalHome);
                              stateRef.current.homeScore = totalHome;
                              const desc = `Correction: -1 Pt (${activeMatch.homeTeamName})`;
                              const nextEvents = [desc, ...events];
                              setEvents(nextEvents);
                              scheduleScoreSync({
                                matchId: activeMatch.id,
                                homeScore: totalHome,
                                currentGameHome: next,
                                recentEvents: nextEvents.slice(0, 10),
                              });
                            }}
                            className="px-3 py-1.5 bg-red-900/50 hover:bg-red-800/60 text-red-300 rounded-xl text-xs font-semibold border border-red-800/40"
                          >
                            -{activeMatch.homeTeamName} 1 Pt
                          </button>
                        )}
                        {currentGameAway > 0 && (
                          <button
                            onClick={() => {
                              const next = currentGameAway - 1;
                              setCurrentGameAway(next);
                              stateRef.current.currentGameAway = next;
                              const totalAway = Math.max(0, awayScore - 1);
                              setAwayScore(totalAway);
                              stateRef.current.awayScore = totalAway;
                              const desc = `Correction: -1 Pt (${activeMatch.awayTeamName})`;
                              const nextEvents = [desc, ...events];
                              setEvents(nextEvents);
                              scheduleScoreSync({
                                matchId: activeMatch.id,
                                awayScore: totalAway,
                                currentGameAway: next,
                                recentEvents: nextEvents.slice(0, 10),
                              });
                            }}
                            className="px-3 py-1.5 bg-red-900/50 hover:bg-red-800/60 text-red-300 rounded-xl text-xs font-semibold border border-red-800/40"
                          >
                            -{activeMatch.awayTeamName} 1 Pt
                          </button>
                        )}
                        {ttGames.length > 0 && (
                          <button
                            onClick={() => {
                              const lastGame = ttGames[ttGames.length - 1];
                              const newGames = ttGames.slice(0, -1);
                              setTtGames(newGames);
                              stateRef.current.ttGames = newGames;
                              setCurrentGameHome(lastGame.home);
                              setCurrentGameAway(lastGame.away);
                              stateRef.current.currentGameHome = lastGame.home;
                              stateRef.current.currentGameAway = lastGame.away;
                              const desc = `Reopened Game ${ttGames.length} (${lastGame.home}–${lastGame.away})`;
                              const nextEvents = [desc, ...events];
                              setEvents(nextEvents);
                              scheduleScoreSync({
                                matchId: activeMatch.id,
                                ttGames: newGames,
                                currentGameHome: lastGame.home,
                                currentGameAway: lastGame.away,
                                recentEvents: nextEvents.slice(0, 10),
                              });
                            }}
                            className="px-3 py-1.5 bg-amber-500/20 hover:bg-amber-500/30 text-amber-300 rounded-xl text-xs font-semibold border border-amber-500/40 ml-auto"
                          >
                            ↩ Reopen Game {ttGames.length}
                          </button>
                        )}
                      </div>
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
