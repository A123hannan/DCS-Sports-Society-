import fs from "fs";
import path from "path";
import { loadPortalContent, PersistenceUnavailableError } from "@/lib/content-store";
import { fetchScheduleFromSupabase, syncScheduleToSupabase } from "./supabase-store";
import { Match } from "./types";

const SCHEDULE_PATH = path.join(process.cwd(), "src", "data", "schedule-store.json");

export type StoredScheduleStrategy = "schedule1" | "schedule2" | "schedule3";
let inMemorySchedule: { matches: Match[]; generatedFor?: string; strategy?: StoredScheduleStrategy } | null = null;
let lastRemoteScheduleFetchAt = 0;
let inFlightScheduleFetch: Promise<Match[]> | null = null;
const SCHEDULE_REMOTE_TTL_MS = 3000;

function normalizeScheduleFingerprint(raw?: string): string | undefined {
  if (!raw) return undefined;
  try {
    const parsed = JSON.parse(raw) as {
      id?: unknown;
      startDate?: unknown;
      days?: unknown;
      dayTimings?: Array<{ day?: unknown; startTime?: unknown; endTime?: unknown }>;
    };
    if (
      typeof parsed?.id === "string" &&
      typeof parsed?.startDate === "string" &&
      typeof parsed?.days === "number" &&
      Array.isArray(parsed?.dayTimings)
    ) {
      return JSON.stringify({
        id: parsed.id,
        startDate: parsed.startDate,
        days: parsed.days,
        dayTimings: [...parsed.dayTimings]
          .map((t) => ({
            day: Number(t.day),
            startTime: String(t.startTime ?? ""),
            endTime: String(t.endTime ?? ""),
          }))
          .sort((a, b) => a.day - b.day),
      });
    }
  } catch {
    // Fall back to raw comparison for non-JSON test fingerprints
  }
  return raw;
}

export function getScheduleFingerprint(config: {
  id: string;
  startDate: string;
  days: number;
  dayTimings: Array<{ day: number; startTime: string; endTime: string }>;
}): string {
  return JSON.stringify({
    id: config.id,
    startDate: config.startDate,
    days: config.days,
    dayTimings: [...config.dayTimings]
      .map((t) => ({
        day: t.day,
        startTime: t.startTime,
        endTime: t.endTime,
      }))
      .sort((a, b) => a.day - b.day),
  });
}

export function getStoredMatches(): Match[] {
  if (inMemorySchedule !== null && Array.isArray(inMemorySchedule.matches)) {
    return isScheduleGenerated() ? inMemorySchedule.matches : [];
  }

  try {
    if (fs.existsSync(SCHEDULE_PATH)) {
      const raw = fs.readFileSync(SCHEDULE_PATH, "utf-8");
      const parsed = JSON.parse(raw);
      if (parsed && Array.isArray(parsed.matches) && isScheduleGenerated()) {
        inMemorySchedule = {
          matches: parsed.matches,
          generatedFor: parsed.generatedFor,
        };
        return parsed.matches;
      }
    }
  } catch (err) {
    console.error("Error reading schedule-store:", err);
  }
  return [];
}

export function getStoredMatchesRaw(): Match[] {
  if (inMemorySchedule !== null && Array.isArray(inMemorySchedule.matches)) {
    return inMemorySchedule.matches;
  }
  try {
    if (fs.existsSync(SCHEDULE_PATH)) {
      const raw = fs.readFileSync(SCHEDULE_PATH, "utf-8");
      const parsed = JSON.parse(raw);
      if (parsed) {
        const matchesList = Array.isArray(parsed) ? parsed : parsed.matches;
        if (Array.isArray(matchesList) && matchesList.length > 0) {
          inMemorySchedule = {
            matches: matchesList,
            generatedFor: parsed.generatedFor,
          };
          return matchesList;
        }
      }
    }
  } catch (err) {
    console.error("Error reading schedule-store raw:", err);
  }
  return [];
}

function writeStoredMatchesToDisk(
  matches: Match[],
  generatedFor?: string,
  strategy?: StoredScheduleStrategy
): boolean {
  const resolvedStrategy =
    strategy ??
    (matches.some(
      (m) =>
        m.id.startsWith("s2-") ||
        m.id.startsWith("custom-") ||
        Boolean(m.groupId) ||
        m.feeders?.some((f) => ("outcome" in f && f.outcome === "loser") || "group" in f)
    )
      ? matches.some((m) => m.id.startsWith("custom-")) ? "schedule3" : "schedule2"
      : "schedule1");
  inMemorySchedule = { matches, generatedFor, strategy: resolvedStrategy };
  lastRemoteScheduleFetchAt = Date.now();
  const contents = generatedFor ? { matches, generatedFor, strategy: resolvedStrategy } : matches;
  try {
    fs.writeFileSync(SCHEDULE_PATH, JSON.stringify(contents, null, 2), "utf-8");
    return true;
  } catch (err: unknown) {
    const errorMsg = err instanceof Error ? err.message : String(err);
    if (!errorMsg.includes("EROFS") && !errorMsg.includes("read-only")) {
      console.warn("Could not write to local schedule-store.json:", errorMsg);
    }
    return false;
  }
}

export function saveStoredMatches(
  matches: Match[],
  generatedFor?: string,
  strategy?: StoredScheduleStrategy
): void {
  writeStoredMatchesToDisk(matches, generatedFor, strategy);
  syncScheduleToSupabase(matches, generatedFor).catch((err) => {
    console.warn("Could not sync schedule to Supabase:", err);
  });
}

export async function saveStoredMatchesAsync(
  matches: Match[],
  generatedFor?: string,
  strategy?: StoredScheduleStrategy
): Promise<void> {
  const localSaved = writeStoredMatchesToDisk(matches, generatedFor, strategy);
  const remoteSaved = await syncScheduleToSupabase(matches, generatedFor);
  if (!localSaved && !remoteSaved) {
    throw new PersistenceUnavailableError();
  }
}

function detectScheduleStrategy(list: Match[]): StoredScheduleStrategy {
  if (list.some((m) => m.id.startsWith("custom-"))) return "schedule3";
  return list.some(
    (m) =>
      m.id.startsWith("s2-") ||
      Boolean(m.groupId) ||
      m.feeders?.some((f) => ("outcome" in f && f.outcome === "loser") || "group" in f)
  )
    ? "schedule2"
    : "schedule1";
}

export function getStoredScheduleStrategy(): StoredScheduleStrategy {
  if (inMemorySchedule?.strategy) return inMemorySchedule.strategy;
  if (inMemorySchedule?.matches?.length) {
    return detectScheduleStrategy(inMemorySchedule.matches);
  }
  try {
    if (fs.existsSync(SCHEDULE_PATH)) {
      const parsed = JSON.parse(fs.readFileSync(SCHEDULE_PATH, "utf-8"));
      if (parsed && (
        parsed.strategy === "schedule1" ||
        parsed.strategy === "schedule2" ||
        parsed.strategy === "schedule3"
      )) {
        return parsed.strategy;
      }
      const list: Match[] = Array.isArray(parsed) ? parsed : (parsed?.matches ?? []);
      return detectScheduleStrategy(list);
    }
  } catch {
    // fallback
  }
  return "schedule1";
}

export function clearStoredMatches(): void {
  inMemorySchedule = { matches: [], generatedFor: "" };
  lastRemoteScheduleFetchAt = Date.now();
  try {
    if (fs.existsSync(SCHEDULE_PATH)) {
      fs.writeFileSync(SCHEDULE_PATH, JSON.stringify({ matches: [], generatedFor: "" }, null, 2), "utf-8");
    }
  } catch {
    // ignore read-only fs
  }
  syncScheduleToSupabase([], "").catch((err) => {
    console.warn("Could not clear schedule in Supabase:", err);
  });
}

export async function clearStoredMatchesAsync(): Promise<void> {
  clearStoredMatches();
  await syncScheduleToSupabase([], "");
}

export function isScheduleGenerated(expectedFingerprint?: string): boolean {
  const expected = normalizeScheduleFingerprint(
    expectedFingerprint ?? getScheduleFingerprint(loadPortalContent().tournament)
  );
  if (inMemorySchedule !== null) {
    return (
      inMemorySchedule.matches.length > 0 &&
      Boolean(inMemorySchedule.generatedFor) &&
      normalizeScheduleFingerprint(inMemorySchedule.generatedFor) === expected
    );
  }

  try {
    if (!fs.existsSync(SCHEDULE_PATH)) return false;
    const parsed = JSON.parse(fs.readFileSync(SCHEDULE_PATH, "utf-8"));
    if (!parsed || !Array.isArray(parsed.matches) || parsed.matches.length === 0) {
      return false;
    }
    inMemorySchedule = {
      matches: parsed.matches,
      generatedFor: parsed.generatedFor,
    };
    return normalizeScheduleFingerprint(parsed.generatedFor) === expected;
  } catch (err) {
    console.error("Error checking generated schedule:", err);
    return false;
  }
}

export function getStoredScheduleTournamentId(): string | null {
  if (inMemorySchedule === null) {
    getStoredMatchesRaw();
  }
  const storedFingerprint = inMemorySchedule?.generatedFor;
  if (!storedFingerprint) return null;
  try {
    const parsed: unknown = JSON.parse(storedFingerprint);
    if (
      typeof parsed === "object" &&
      parsed !== null &&
      "id" in parsed &&
      typeof parsed.id === "string"
    ) {
      return parsed.id;
    }
  } catch {
    return null;
  }
  return null;
}

export async function getStoredMatchesAsync(forceRefresh = false): Promise<Match[]> {
  if (
    !forceRefresh &&
    inMemorySchedule &&
    Date.now() - lastRemoteScheduleFetchAt < SCHEDULE_REMOTE_TTL_MS
  ) {
    return isScheduleGenerated() ? inMemorySchedule.matches : [];
  }
  if (!forceRefresh && inFlightScheduleFetch) {
    return inFlightScheduleFetch;
  }

  const fetchPromise = (async () => {
    try {
      const remote = await fetchScheduleFromSupabase();
      lastRemoteScheduleFetchAt = Date.now();
      if (remote) {
        inMemorySchedule = {
          ...remote,
          strategy: detectScheduleStrategy(remote.matches),
        };
        return isScheduleGenerated() ? remote.matches : [];
      }
      return getStoredMatches();
    } finally {
      if (!forceRefresh) {
        inFlightScheduleFetch = null;
      }
    }
  })();

  if (!forceRefresh) {
    inFlightScheduleFetch = fetchPromise;
  }
  return fetchPromise;
}

export function updateStoredMatch(matchId: string, updates: Partial<Match>): Match | null {
  const matches = getStoredMatchesRaw();
  const index = matches.findIndex((m) => m.id === matchId);
  if (index === -1) return null;
  const current = matches[index];
  const updated: Match = {
    ...current,
    ...updates,
    id: current.id,
  };
  matches[index] = updated;
  saveStoredMatches(matches, inMemorySchedule?.generatedFor, inMemorySchedule?.strategy);
  return updated;
}

export async function updateStoredMatchAsync(
  matchId: string,
  updates: Partial<Match>
): Promise<Match | null> {
  const matches = getStoredMatchesRaw();
  const index = matches.findIndex((m) => m.id === matchId);
  if (index === -1) return null;
  const current = matches[index];
  const updated: Match = {
    ...current,
    ...updates,
    id: current.id,
  };
  matches[index] = updated;
  await saveStoredMatchesAsync(matches, inMemorySchedule?.generatedFor, inMemorySchedule?.strategy);
  return updated;
}
