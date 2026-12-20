import fs from "fs";
import path from "path";
import { getTeams, getSports, getVenues } from "@/lib/data";
import { loadPortalContent, PersistenceUnavailableError } from "@/lib/content-store";
import {
  clearStoredMatches,
  clearStoredMatchesAsync,
  getStoredMatches,
  getStoredMatchesRaw,
  getStoredScheduleTournamentId,
  updateStoredMatch,
  updateStoredMatchAsync,
} from "@/lib/schedule-store";
import type { Match } from "@/lib/types";

export interface MatchAssignment {
  matchId: string;
  umpireId: string;
  umpireName: string;
  umpireEmail: string;
  task: string;
  rules: string;
  updatedAt: string;
}

export interface LiveMatchState {
  status: "scheduled" | "live" | "finished";
  homeScore: number;
  awayScore: number;
  scoreNote: string;
  currentOver?: string;
  maxOvers?: number;
  innings?: 1 | 2;
  firstInningsScore?: { runs: number; wickets: number; team: string } | null;
  balls?: number;
  wickets?: number;
  battingTeam?: string;
  winner?: string | null;
  loser?: string | null;
  recentEvents?: string[];
  badmintonTargetPoints?: number;
  badmintonMaxSets?: number;
  badmintonSets?: Array<{ home: number; away: number }>;
  currentSetHome?: number;
  currentSetAway?: number;
  ttTargetPoints?: number;
  ttMaxGames?: number;
  ttGames?: Array<{ home: number; away: number }>;
  currentGameHome?: number;
  currentGameAway?: number;
  footballHalfMinutes?: number;
  footballPeriod?: string;
  basketballMaxQuarters?: number;
  basketballQuarterMinutes?: number;
  basketballQuarter?: number;
  matchSeconds?: number;
  updatedAt: string;
}

interface ScoreRevision {
  previousState: LiveMatchState;
  timestamp: string;
}

interface ScoreAuditEntry {
  matchId: string;
  action: "score_update" | "undo" | "downstream_reset" | "schedule_reset" | "tournament_reset" | "schedule_edit";
  timestamp: string;
  details?: string;
  before?: LiveMatchState;
  after?: LiveMatchState;
}

const STORE_PATH = path.join(process.cwd(), "src", "data", "live-matches-state.json");

export interface MatchStoreData {
  assignments: Record<string, MatchAssignment>;
  liveStates: Record<string, LiveMatchState>;
  scoreHistory: Record<string, ScoreRevision[]>;
  scoreAudit: ScoreAuditEntry[];
}

import {
  fetchMatchesStoreFromSupabase,
  syncMatchesStoreToSupabase,
} from "./supabase-store";

let inMemoryMatchStore: MatchStoreData | null = null;
let lastStoreMtime = 0;
let lastRemoteMatchHydrateAt = 0;
let inFlightMatchHydrate: Promise<void> | null = null;
const MATCH_HYDRATE_TTL_MS = 2000;

export function loadStore(): MatchStoreData {
  try {
    if (fs.existsSync(STORE_PATH)) {
      const stat = fs.statSync(STORE_PATH);
      if (inMemoryMatchStore && stat.mtimeMs === lastStoreMtime) {
        return inMemoryMatchStore;
      }
      const raw = fs.readFileSync(STORE_PATH, "utf-8");
      const parsed = JSON.parse(raw) as Partial<MatchStoreData>;
      lastStoreMtime = stat.mtimeMs;
      inMemoryMatchStore = {
        assignments: parsed.assignments ?? {},
        liveStates: parsed.liveStates ?? {},
        scoreHistory: parsed.scoreHistory ?? {},
        scoreAudit: parsed.scoreAudit ?? [],
      };
      return inMemoryMatchStore;
    }
  } catch (err) {
    console.error("Error loading match store:", err);
  }
  if (inMemoryMatchStore) return inMemoryMatchStore;
  inMemoryMatchStore = { assignments: {}, liveStates: {}, scoreHistory: {}, scoreAudit: [] };
  return inMemoryMatchStore;
}

export async function hydrateMatchStoreFromSupabase(forceRefresh = false): Promise<void> {
  if (!forceRefresh && Date.now() - lastRemoteMatchHydrateAt < MATCH_HYDRATE_TTL_MS) {
    return;
  }
  if (!forceRefresh && inFlightMatchHydrate) {
    return inFlightMatchHydrate;
  }

  const hydratePromise = (async () => {
    try {
      const remote = await fetchMatchesStoreFromSupabase();
      lastRemoteMatchHydrateAt = Date.now();
      if (!remote) return;

      if (forceRefresh) {
        inMemoryMatchStore = {
          assignments: { ...(remote.assignments ?? {}) },
          liveStates: { ...(remote.liveStates ?? {}) },
          scoreHistory: { ...(remote.scoreHistory ?? {}) },
          scoreAudit: (remote.scoreAudit ?? []).slice(-2000),
        };
        return;
      }

      const store = loadStore();
      let latestResetMs = 0;
      let latestResetAction: ScoreAuditEntry["action"] | null = null;
      for (const entry of remote.scoreAudit ?? []) {
        if (entry.action !== "schedule_reset" && entry.action !== "tournament_reset") continue;
        const ts = Date.parse(entry.timestamp);
        if (Number.isFinite(ts) && ts >= latestResetMs) {
          latestResetMs = ts;
          latestResetAction = entry.action;
        }
      }
      if (latestResetMs > 0) {
        for (const [matchId, liveState] of Object.entries(store.liveStates)) {
          const ts = Date.parse(liveState.updatedAt);
          if (!Number.isFinite(ts) || ts <= latestResetMs) {
            delete store.liveStates[matchId];
          }
        }
        for (const [matchId, history] of Object.entries(store.scoreHistory)) {
          const latestTs = Date.parse(history[history.length - 1]?.timestamp ?? "");
          if (!Number.isFinite(latestTs) || latestTs <= latestResetMs) {
            delete store.scoreHistory[matchId];
          }
        }
        if (latestResetAction === "schedule_reset") {
          for (const [matchId, assignment] of Object.entries(store.assignments)) {
            const ts = Date.parse(assignment.updatedAt);
            if (!Number.isFinite(ts) || ts <= latestResetMs) {
              delete store.assignments[matchId];
            }
          }
        }
      }
      for (const [matchId, assignment] of Object.entries(remote.assignments ?? {})) {
        const existing = store.assignments[matchId];
        if (
          !existing ||
          (assignment.updatedAt &&
            (!existing.updatedAt || new Date(assignment.updatedAt) >= new Date(existing.updatedAt)))
        ) {
          store.assignments[matchId] = assignment;
        }
      }
      for (const [matchId, liveState] of Object.entries(remote.liveStates ?? {})) {
        const existing = store.liveStates[matchId];
        if (!existing || new Date(liveState.updatedAt) >= new Date(existing.updatedAt)) {
          store.liveStates[matchId] = liveState;
        }
      }
      for (const [matchId, history] of Object.entries(remote.scoreHistory ?? {})) {
        const existing = store.scoreHistory[matchId] ?? [];
        const remoteLatest = history[history.length - 1]?.timestamp;
        const localLatest = existing[existing.length - 1]?.timestamp;
        if (!localLatest || (remoteLatest && new Date(remoteLatest) >= new Date(localLatest))) {
          store.scoreHistory[matchId] = history;
        }
      }
      if (remote.scoreAudit?.length) {
        store.scoreAudit = remote.scoreAudit.slice(-2000);
      }
      inMemoryMatchStore = store;
    } finally {
      if (!forceRefresh) {
        inFlightMatchHydrate = null;
      }
    }
  })();

  if (!forceRefresh) {
    inFlightMatchHydrate = hydratePromise;
  }
  return hydratePromise;
}

export function isMatchLocked(matchId: string): boolean {
  const liveStatus = loadStore().liveStates[matchId]?.status;
  const scheduledStatus = getStoredMatches().find((match) => match.id === matchId)?.status;
  return (
    liveStatus === "live" ||
    liveStatus === "finished" ||
    scheduledStatus === "live" ||
    scheduledStatus === "finished"
  );
}

export function hasAnyStartedMatch(tournamentId: string): boolean {
  const storedTournamentId = getStoredScheduleTournamentId();
  if (storedTournamentId && storedTournamentId !== tournamentId) {
    return false;
  }
  const store = loadStore();
  return getStoredMatchesRaw().some((match) => {
    const liveStatus = store.liveStates[match.id]?.status;
    return (
      liveStatus === "live" ||
      liveStatus === "finished" ||
      match.status === "live" ||
      match.status === "finished"
    );
  });
}

function writeStoreToDisk(data: MatchStoreData): boolean {
  try {
    fs.writeFileSync(STORE_PATH, JSON.stringify(data, null, 2), "utf-8");
    const stat = fs.statSync(STORE_PATH);
    lastStoreMtime = stat.mtimeMs;
    return true;
  } catch (err: unknown) {
    const errorMsg = err instanceof Error ? err.message : String(err);
    if (!errorMsg.includes("EROFS") && !errorMsg.includes("read-only")) {
      console.warn("Could not write to local matches-store.json:", errorMsg);
    }
    return false;
  }
}

function saveStore(data: MatchStoreData) {
  inMemoryMatchStore = data;
  lastRemoteMatchHydrateAt = Date.now();
  writeStoreToDisk(data);
  syncMatchesStoreToSupabase(data).catch((err) => {
    console.warn("Could not sync match store to Supabase:", err);
  });
}

async function saveStoreAsync(data: MatchStoreData): Promise<void> {
  inMemoryMatchStore = data;
  lastRemoteMatchHydrateAt = Date.now();
  const localSaved = writeStoreToDisk(data);
  const remoteSaved = await syncMatchesStoreToSupabase(data);
  if (!localSaved && !remoteSaved) {
    throw new PersistenceUnavailableError();
  }
}

export function clearMatchOperationalData(purgeAudit = false) {
  const store = loadStore();
  store.assignments = {};
  store.liveStates = {};
  store.scoreHistory = {};
  if (purgeAudit) {
    store.scoreAudit = [];
  } else {
    store.scoreAudit.push({
      matchId: "*",
      action: "schedule_reset",
      timestamp: new Date().toISOString(),
    });
    store.scoreAudit = store.scoreAudit.slice(-2000);
  }
  saveStore(store);
}

export async function clearMatchOperationalDataAsync(purgeAudit = false): Promise<void> {
  const store = loadStore();
  store.assignments = {};
  store.liveStates = {};
  store.scoreHistory = {};
  if (purgeAudit) {
    store.scoreAudit = [];
  } else {
    store.scoreAudit.push({
      matchId: "*",
      action: "schedule_reset",
      timestamp: new Date().toISOString(),
    });
    store.scoreAudit = store.scoreAudit.slice(-2000);
  }
  inMemoryMatchStore = store;
  try {
    fs.writeFileSync(STORE_PATH, JSON.stringify(store, null, 2), "utf-8");
    const stat = fs.statSync(STORE_PATH);
    lastStoreMtime = stat.mtimeMs;
  } catch (err: unknown) {
    const errorMsg = err instanceof Error ? err.message : String(err);
    if (!errorMsg.includes("EROFS") && !errorMsg.includes("read-only")) {
      console.warn("Could not write to local matches-store.json:", errorMsg);
    }
  }
  await syncMatchesStoreToSupabase(store);
}

export function resetMatchProgressForLaunch() {
  const store = loadStore();
  store.liveStates = {};
  store.scoreHistory = {};
  store.scoreAudit.push({
    matchId: "*",
    action: "tournament_reset",
    timestamp: new Date().toISOString(),
  });
  store.scoreAudit = store.scoreAudit.slice(-2000);
  saveStore(store);
}

export async function resetMatchProgressForLaunchAsync(): Promise<void> {
  const store = loadStore();
  store.liveStates = {};
  store.scoreHistory = {};
  store.scoreAudit.push({
    matchId: "*",
    action: "tournament_reset",
    timestamp: new Date().toISOString(),
  });
  store.scoreAudit = store.scoreAudit.slice(-2000);
  inMemoryMatchStore = store;
  lastRemoteMatchHydrateAt = Date.now();
  try {
    fs.writeFileSync(STORE_PATH, JSON.stringify(store, null, 2), "utf-8");
    const stat = fs.statSync(STORE_PATH);
    lastStoreMtime = stat.mtimeMs;
  } catch (err: unknown) {
    const errorMsg = err instanceof Error ? err.message : String(err);
    if (!errorMsg.includes("EROFS") && !errorMsg.includes("read-only")) {
      console.warn("Could not write to local matches-store.json:", errorMsg);
    }
  }
  await syncMatchesStoreToSupabase(store);
}

export function invalidateStoredSchedule(purgeAudit = false) {
  clearStoredMatches();
  clearMatchOperationalData(purgeAudit);
}

export async function invalidateStoredScheduleAsync(purgeAudit = false): Promise<void> {
  await clearStoredMatchesAsync();
  await clearMatchOperationalDataAsync(purgeAudit);
}

function formatGameTime(mins: number): string {
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  const period = h >= 12 ? "PM" : "AM";
  const displayH = h % 12 === 0 ? 12 : h % 12;
  return `${displayH}:${String(m).padStart(2, "0")} ${period}`;
}

export function getAllEnrichedMatches(
  forceIncludeAll = false,
  matches: Match[] = getStoredMatches()
) {
  const tournamentIsLive = loadPortalContent().tournament.status === "live";
  if (!forceIncludeAll && !tournamentIsLive) return [];
  const teams = getTeams();
  const sports = getSports();
  const venues = getVenues();
  const store = loadStore();

  const teamMap = new Map(teams.map((t) => [t.id, t.name]));
  teamMap.set("alumni-m", "Alumni");
  teamMap.set("alumni-f", "Alumni");
  const sportMap = new Map(sports.map((s) => [s.id, s]));
  const venueMap = new Map(venues.map((v) => [v.id, v.name]));
  const matchById = new Map(matches.map((match) => [match.id, match]));
  const getFeederPlaceholder = (feeder: Match["feeders"][number] | undefined) => {
    if (!feeder) return "TBD";
    if ("group" in feeder) {
      const suffix = feeder.group.split("-").pop()?.toUpperCase() || feeder.group;
      return suffix === "QUAL" ? `Qualifier #${feeder.rank}` : `Group ${suffix} #${feeder.rank}`;
    }
    if (!("match" in feeder)) return "TBD";
    const source = matchById.get(feeder.match);
    const roleLabel = feeder.outcome === "loser" ? "Loser" : "Winner";
    return source
      ? `${roleLabel} of ${source.roundName} Match ${source.index + 1}`
      : `${roleLabel} of previous match`;
  };

  // Create maps of match winners/losers and completed group standings to advance bracket feeders
  const matchWinners = new Map<string, string>();
  const matchLosers = new Map<string, string>();
  const groupMatches = new Map<string, Match[]>();
  for (const m of matches) {
    const groupId = !m.isExhibition ? m.groupId : undefined;
    if (groupId) {
      const list = groupMatches.get(groupId) ?? [];
      list.push(m);
      groupMatches.set(groupId, list);
    }
    const live = tournamentIsLive ? store.liveStates[m.id] : undefined;
    const win = tournamentIsLive ? live?.winner || m.winner : null;
    if (win) {
      matchWinners.set(m.id, win);
      const explicitLoser = tournamentIsLive ? live?.loser : null;
      const inferredLoser =
        explicitLoser ||
        (m.home && m.away ? (win === m.home ? m.away : win === m.away ? m.home : null) : null);
      if (inferredLoser) {
        matchLosers.set(m.id, inferredLoser);
      }
    }
  }

  const groupStandings = new Map<string, string[]>();
  if (tournamentIsLive) {
    for (const [groupId, gMatches] of groupMatches) {
      const allFinished = gMatches.every((gm) => {
        const live = store.liveStates[gm.id];
        return (live?.status || gm.status) === "finished";
      });
      if (!allFinished) continue;

      const stats = new Map<
        string,
        { teamId: string; points: number; wins: number; diff: number; scored: number }
      >();
      const ensureTeam = (teamId: string) => {
        let entry = stats.get(teamId);
        if (!entry) {
          entry = { teamId, points: 0, wins: 0, diff: 0, scored: 0 };
          stats.set(teamId, entry);
        }
        return entry;
      };

      for (const gm of gMatches) {
        if (!gm.home || !gm.away) continue;
        const homeStats = ensureTeam(gm.home);
        const awayStats = ensureTeam(gm.away);
        const live = store.liveStates[gm.id];
        const homeScore = live?.homeScore ?? gm.score?.home ?? 0;
        const awayScore = live?.awayScore ?? gm.score?.away ?? 0;
        const win = live?.winner || gm.winner;

        homeStats.scored += homeScore;
        homeStats.diff += homeScore - awayScore;
        awayStats.scored += awayScore;
        awayStats.diff += awayScore - homeScore;

        if (win === gm.home) {
          homeStats.wins += 1;
          homeStats.points += 2;
        } else if (win === gm.away) {
          awayStats.wins += 1;
          awayStats.points += 2;
        } else {
          homeStats.points += 1;
          awayStats.points += 1;
        }
      }

      const ranked = [...stats.values()]
        .sort(
          (a, b) =>
            b.points - a.points ||
            b.wins - a.wins ||
            b.diff - a.diff ||
            b.scored - a.scored ||
            a.teamId.localeCompare(b.teamId)
        )
        .map((entry) => entry.teamId);
      groupStandings.set(groupId, ranked);
    }
  }

  return matches.map((m) => {
    const sport = sportMap.get(m.sportId);
    const assignment = store.assignments[m.id];
    const live = tournamentIsLive ? store.liveStates[m.id] : undefined;

    // Dynamic resolution from feeders
    let homeTeamId = m.home;
    let awayTeamId = m.away;

    if (m.feeders && m.feeders[0]) {
      const f0 = m.feeders[0];
      if ("match" in f0) {
        homeTeamId = f0.outcome === "loser"
          ? matchLosers.get(f0.match) || null
          : matchWinners.get(f0.match) || null;
      } else if ("group" in f0) {
        homeTeamId = groupStandings.get(f0.group)?.[f0.rank - 1] || null;
      } else if ("team" in f0) {
        homeTeamId = f0.team;
      }
    }

    if (m.feeders && m.feeders[1]) {
      const f1 = m.feeders[1];
      if ("match" in f1) {
        awayTeamId = f1.outcome === "loser"
          ? matchLosers.get(f1.match) || null
          : matchWinners.get(f1.match) || null;
      } else if ("group" in f1) {
        awayTeamId = groupStandings.get(f1.group)?.[f1.rank - 1] || null;
      } else if ("team" in f1) {
        awayTeamId = f1.team;
      }
    }

    const currentStatus = live?.status || m.status || "scheduled";
    const winnerId = live?.winner || m.winner || null;
    const loserId = live?.loser || (winnerId && homeTeamId && awayTeamId ? (winnerId === homeTeamId ? awayTeamId : homeTeamId) : null);

    const startMinutes = m.start;
    const endMinutes = m.end;

    return {
      id: m.id,
      sportId: m.sportId,
      sportName: sport?.name || m.sportId,
      sportColor: (sport as { color?: string } | undefined)?.color || "#1A6FBF",
      gender: m.gender,
      roundName: m.roundName,
      round: m.round,
      rounds: m.rounds,
      index: m.index,
      homeTeamId,
      homeTeamName: homeTeamId
        ? teamMap.get(homeTeamId) || homeTeamId
        : getFeederPlaceholder(m.feeders[0]),
      awayTeamId,
      awayTeamName: awayTeamId
        ? teamMap.get(awayTeamId) || awayTeamId
        : getFeederPlaceholder(m.feeders[1]),
      venueId: m.venueId,
      venueName: venueMap.get(m.venueId) || m.venueId,
      day: m.day,
      startMinutes,
      endMinutes,
      startTimeFormatted: formatGameTime(startMinutes),
      endTimeFormatted: formatGameTime(endMinutes),
      status: currentStatus,
      winner: winnerId,
      loser: loserId,
      score: !tournamentIsLive
        ? undefined
        : live
          ? { home: live.homeScore, away: live.awayScore, note: live.scoreNote }
          : m.score,
      liveState: live
        ? { ...live, canUndo: (store.scoreHistory[m.id]?.length ?? 0) > 0 }
        : null,
      start: startMinutes,
      end: endMinutes,
      home: homeTeamId,
      away: awayTeamId,
      feeders: m.feeders,
      groupId: m.groupId,
      provisional: m.provisional,
      assignment: assignment || null,
    };
  }).sort(
    (a, b) => a.day - b.day || a.startMinutes - b.startMinutes || a.id.localeCompare(b.id)
  );
}

export function getDependentMatchIds(matches: Match[], sourceMatchId: string): string[] {
  const dependentIds = new Set<string>();
  const pending = [sourceMatchId];
  const matchById = new Map(matches.map((match) => [match.id, match]));
  while (pending.length > 0) {
    const parentId = pending.pop();
    if (!parentId) continue;
    const parentGroupId = matchById.get(parentId)?.groupId;
    for (const match of matches) {
      if (
        !dependentIds.has(match.id) &&
        match.feeders.some(
          (feeder) =>
            ("match" in feeder && feeder.match === parentId) ||
            (parentGroupId && "group" in feeder && feeder.group === parentGroupId)
        )
      ) {
        dependentIds.add(match.id);
        pending.push(match.id);
      }
    }
  }
  return [...dependentIds];
}

export function setMatchAssignment(
  matchId: string,
  assignment: Omit<MatchAssignment, "matchId" | "updatedAt">
) {
  const store = loadStore();
  store.assignments[matchId] = {
    ...assignment,
    matchId,
    updatedAt: new Date().toISOString(),
  };
  saveStore(store);
  return store.assignments[matchId];
}

export function setMatchAssignments(
  matchIds: string[],
  assignment: Omit<MatchAssignment, "matchId" | "updatedAt">
): MatchAssignment[] {
  const store = loadStore();
  const updatedAt = new Date().toISOString();
  const assignments = matchIds.map((matchId) => ({
    ...assignment,
    matchId,
    updatedAt,
  }));
  for (const assigned of assignments) {
    store.assignments[assigned.matchId] = assigned;
  }
  saveStore(store);
  return assignments;
}

export async function setMatchAssignmentsAsync(
  matchIds: string[],
  assignment: Omit<MatchAssignment, "matchId" | "updatedAt">
): Promise<MatchAssignment[]> {
  const store = loadStore();
  const updatedAt = new Date().toISOString();
  const assignments = matchIds.map((matchId) => ({
    ...assignment,
    matchId,
    updatedAt,
  }));
  for (const assigned of assignments) {
    store.assignments[assigned.matchId] = assigned;
  }
  await saveStoreAsync(store);
  return assignments;
}

export function unassignMatch(matchId: string): boolean {
  const store = loadStore();
  if (store.assignments[matchId]) {
    delete store.assignments[matchId];
    saveStore(store);
    return true;
  }
  return false;
}

export async function unassignMatchAsync(matchId: string): Promise<boolean> {
  const store = loadStore();
  if (store.assignments[matchId]) {
    delete store.assignments[matchId];
    await saveStoreAsync(store);
    return true;
  }
  return false;
}

function applyLiveScoreUpdate(
  store: MatchStoreData,
  matchId: string,
  update: Partial<LiveMatchState>
): LiveMatchState {
  const current = store.liveStates[matchId] || {
    status: "scheduled",
    homeScore: 0,
    awayScore: 0,
    scoreNote: "",
    updatedAt: new Date().toISOString(),
  };
  const updated: LiveMatchState = {
    ...current,
    ...update,
    updatedAt: new Date().toISOString(),
  };
  const changed =
    current.status !== updated.status ||
    current.homeScore !== updated.homeScore ||
    current.awayScore !== updated.awayScore ||
    current.scoreNote !== updated.scoreNote ||
    current.balls !== updated.balls ||
    current.wickets !== updated.wickets ||
    current.winner !== updated.winner ||
    current.loser !== updated.loser;

  if (changed) {
    const history = store.scoreHistory[matchId] ?? [];
    history.push({ previousState: current, timestamp: new Date().toISOString() });
    store.scoreHistory[matchId] = history.slice(-100);
    store.scoreAudit.push({
      matchId,
      action: "score_update",
      timestamp: new Date().toISOString(),
      before: current,
      after: updated,
    });
    store.scoreAudit = store.scoreAudit.slice(-2000);
  }

  store.liveStates[matchId] = updated;
  return updated;
}

export function updateMatchLiveScore(
  matchId: string,
  update: Partial<LiveMatchState>
) {
  const store = loadStore();
  const updated = applyLiveScoreUpdate(store, matchId, update);
  saveStore(store);
  return updated;
}

export async function updateMatchLiveScoreAsync(
  matchId: string,
  update: Partial<LiveMatchState>
): Promise<LiveMatchState> {
  const store = loadStore();
  const updated = applyLiveScoreUpdate(store, matchId, update);
  await saveStoreAsync(store);
  return updated;
}

function applyUndoLastMatchUpdate(
  store: MatchStoreData,
  matchId: string
): LiveMatchState | null {
  const history = store.scoreHistory[matchId];
  const revision = history?.pop();
  if (!revision) return null;

  const current = store.liveStates[matchId];
  store.liveStates[matchId] = {
    ...revision.previousState,
    updatedAt: new Date().toISOString(),
  };
  if (history.length === 0) delete store.scoreHistory[matchId];

  if (current?.winner && current.winner !== revision.previousState.winner) {
    const dependentMatchIds = getDependentMatchIds(getStoredMatches(), matchId);
    for (const dependentId of dependentMatchIds) {
      const before = store.liveStates[dependentId];
      delete store.liveStates[dependentId];
      delete store.scoreHistory[dependentId];
      store.scoreAudit.push({
        matchId: dependentId,
        action: "downstream_reset",
        timestamp: new Date().toISOString(),
        before,
      });
    }
  }
  store.scoreAudit.push({
    matchId,
    action: "undo",
    timestamp: new Date().toISOString(),
    before: current,
    after: store.liveStates[matchId],
  });
  store.scoreAudit = store.scoreAudit.slice(-2000);
  return store.liveStates[matchId];
}

export function undoLastMatchUpdate(matchId: string): LiveMatchState | null {
  const store = loadStore();
  const result = applyUndoLastMatchUpdate(store, matchId);
  if (!result) return null;
  saveStore(store);
  return result;
}

export async function undoLastMatchUpdateAsync(matchId: string): Promise<LiveMatchState | null> {
  const store = loadStore();
  const result = applyUndoLastMatchUpdate(store, matchId);
  if (!result) return null;
  await saveStoreAsync(store);
  return result;
}

function applyResetMatchScore(store: MatchStoreData, matchId: string): LiveMatchState {
  const current = store.liveStates[matchId];
  delete store.scoreHistory[matchId];

  if (current?.winner) {
    const dependentMatchIds = getDependentMatchIds(getStoredMatches(), matchId);
    for (const dependentId of dependentMatchIds) {
      const before = store.liveStates[dependentId];
      delete store.liveStates[dependentId];
      delete store.scoreHistory[dependentId];
      store.scoreAudit.push({
        matchId: dependentId,
        action: "downstream_reset",
        timestamp: new Date().toISOString(),
        before,
      });
    }
  }

  const resetState: LiveMatchState = {
    status: "scheduled",
    homeScore: 0,
    awayScore: 0,
    scoreNote: "",
    currentOver: "0.0",
    maxOvers: current?.maxOvers ?? 6,
    innings: 1,
    firstInningsScore: null,
    balls: 0,
    wickets: 0,
    battingTeam: "home",
    winner: null,
    loser: null,
    badmintonSets: [],
    currentSetHome: 0,
    currentSetAway: 0,
    ttGames: [],
    currentGameHome: 0,
    currentGameAway: 0,
    footballPeriod: "1st Half",
    basketballQuarter: 1,
    recentEvents: ["Match score reset to initial 0-0 stage"],
    updatedAt: new Date().toISOString(),
  };

  store.liveStates[matchId] = resetState;
  store.scoreAudit.push({
    matchId,
    action: "score_update",
    timestamp: new Date().toISOString(),
    before: current,
    after: resetState,
  });
  store.scoreAudit = store.scoreAudit.slice(-2000);
  return resetState;
}

export function resetMatchScore(matchId: string): LiveMatchState {
  const store = loadStore();
  const resetState = applyResetMatchScore(store, matchId);
  saveStore(store);
  return resetState;
}

export async function resetMatchScoreAsync(matchId: string): Promise<LiveMatchState> {
  const store = loadStore();
  const resetState = applyResetMatchScore(store, matchId);
  await saveStoreAsync(store);
  return resetState;
}

export function finishMatch(
  matchId: string,
  winnerId: string,
  loserId?: string,
  homeScore?: number,
  awayScore?: number,
  note?: string
) {
  return updateMatchLiveScore(matchId, {
    status: "finished",
    winner: winnerId,
    loser: loserId,
    homeScore: homeScore !== undefined ? homeScore : undefined,
    awayScore: awayScore !== undefined ? awayScore : undefined,
    scoreNote: note || "",
    recentEvents: [`Match finished! Winner: ${winnerId}`],
  });
}

export function recordScheduleEdit(matchId: string, details: string): void {
  const store = loadStore();
  store.scoreAudit.push({
    matchId,
    action: "schedule_edit",
    timestamp: new Date().toISOString(),
    details,
  });
  store.scoreAudit = store.scoreAudit.slice(-2000);
  saveStore(store);
}

export async function recordScheduleEditAsync(matchId: string, details: string): Promise<void> {
  const store = loadStore();
  store.scoreAudit.push({
    matchId,
    action: "schedule_edit",
    timestamp: new Date().toISOString(),
    details,
  });
  store.scoreAudit = store.scoreAudit.slice(-2000);
  await saveStoreAsync(store);
}

function buildFixtureUpdates(updates: {
  day?: number;
  start?: number;
  end?: number;
  venueId?: string;
  home?: string | null;
  away?: string | null;
  status?: "scheduled" | "live" | "finished" | "postponed";
  winner?: string | null;
  score?: { home: number; away: number; note?: string };
}) {
  const matchUpdates: Partial<Match> = {};
  if (updates.day !== undefined) matchUpdates.day = updates.day;
  if (updates.start !== undefined) matchUpdates.start = updates.start;
  if (updates.end !== undefined) matchUpdates.end = updates.end;
  if (updates.venueId !== undefined) matchUpdates.venueId = updates.venueId;
  if (updates.home !== undefined) matchUpdates.home = updates.home;
  if (updates.away !== undefined) matchUpdates.away = updates.away;
  if (updates.status !== undefined) {
    matchUpdates.status = updates.status;
  } else if (updates.winner) {
    matchUpdates.status = "finished";
  }
  if (updates.winner !== undefined) matchUpdates.winner = updates.winner;
  if (updates.score !== undefined) matchUpdates.score = updates.score;

  let liveUpdate: Partial<LiveMatchState> | null = null;
  if (
    updates.status !== undefined ||
    updates.winner !== undefined ||
    updates.score !== undefined
  ) {
    liveUpdate = {};
    if (updates.status) {
      liveUpdate.status = updates.status === "postponed" ? "scheduled" : updates.status;
    } else if (updates.winner) {
      liveUpdate.status = "finished";
    }
    if (updates.winner !== undefined) {
      liveUpdate.winner = updates.winner;
      if (updates.winner && updates.home && updates.away) {
        liveUpdate.loser = updates.winner === updates.home ? updates.away : updates.home;
      }
    }
    if (updates.score) {
      liveUpdate.homeScore = updates.score.home;
      liveUpdate.awayScore = updates.score.away;
      liveUpdate.scoreNote = updates.score.note || "";
    }
  }
  return { matchUpdates, liveUpdate };
}

export function editMatchFixture(
  matchId: string,
  updates: {
    day?: number;
    start?: number;
    end?: number;
    venueId?: string;
    home?: string | null;
    away?: string | null;
    status?: "scheduled" | "live" | "finished" | "postponed";
    winner?: string | null;
    score?: { home: number; away: number; note?: string };
  }
) {
  const { matchUpdates, liveUpdate } = buildFixtureUpdates(updates);
  if (Object.keys(matchUpdates).length > 0) {
    updateStoredMatch(matchId, matchUpdates);
  }
  if (liveUpdate) {
    updateMatchLiveScore(matchId, liveUpdate);
  }
  return getAllEnrichedMatches(true).find((m) => m.id === matchId) || null;
}

export async function editMatchFixtureAsync(
  matchId: string,
  updates: {
    day?: number;
    start?: number;
    end?: number;
    venueId?: string;
    home?: string | null;
    away?: string | null;
    status?: "scheduled" | "live" | "finished" | "postponed";
    winner?: string | null;
    score?: { home: number; away: number; note?: string };
  }
) {
  const { matchUpdates, liveUpdate } = buildFixtureUpdates(updates);
  if (Object.keys(matchUpdates).length > 0) {
    await updateStoredMatchAsync(matchId, matchUpdates);
  }
  if (liveUpdate) {
    await updateMatchLiveScoreAsync(matchId, liveUpdate);
  }
  return getAllEnrichedMatches(true).find((m) => m.id === matchId) || null;
}
