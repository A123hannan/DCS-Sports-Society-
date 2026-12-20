import fs from "fs";
import path from "path";
import { Tournament, TournamentSport, TournamentStatus, DayTiming, Venue } from "./types";
import { adaptSportScheduleForDays } from "./tournament-dates";
import defaultSportsJson from "@/data/sports.json";
import defaultTournamentPresetJson from "@/data/default-tournament-preset.json";

const TOURNAMENTS_PATH = path.join(process.cwd(), "src", "data", "tournaments-store.json");
const DEFAULT_TOURNAMENT_PRESET = defaultTournamentPresetJson as Tournament;

export function getDefaultSportsConfig(
  defaultTimings?: DayTiming[],
  classPoolIds?: string[]
): TournamentSport[] {
  const targetDays = defaultTimings?.length ?? DEFAULT_TOURNAMENT_PRESET.days;
  const presetSports = DEFAULT_TOURNAMENT_PRESET.sports;
  const allowedClassSet = classPoolIds && classPoolIds.length > 0 ? new Set(classPoolIds) : null;
  if (Array.isArray(presetSports) && presetSports.length > 0) {
    return presetSports.map((sport) => {
      const cloned: TournamentSport = JSON.parse(JSON.stringify(sport)) as TournamentSport;
      if (!allowedClassSet) {
        delete cloned.classIds;
        delete cloned.preliminaryGroups;
        delete cloned.usePreliminaryGroups;
      } else {
        if (cloned.classIds) {
          const nextClassIds: { male?: string[]; female?: string[] } = {};
          if (cloned.classIds.male) {
            nextClassIds.male = cloned.classIds.male.filter((id) => allowedClassSet.has(id));
          }
          if (cloned.classIds.female) {
            nextClassIds.female = cloned.classIds.female.filter((id) => allowedClassSet.has(id));
          }
          cloned.classIds = nextClassIds;
        }
        if (cloned.preliminaryGroups) {
          const maleValid =
            cloned.preliminaryGroups.male?.flat().every((id) => allowedClassSet.has(id)) ?? false;
          const femaleValid =
            cloned.preliminaryGroups.female?.flat().every((id) => allowedClassSet.has(id)) ?? false;
          if (!maleValid && !femaleValid) {
            delete cloned.preliminaryGroups;
            delete cloned.usePreliminaryGroups;
          } else {
            cloned.preliminaryGroups = {
              ...(maleValid ? { male: cloned.preliminaryGroups.male } : {}),
              ...(femaleValid ? { female: cloned.preliminaryGroups.female } : {}),
            };
          }
        }
      }
      if (targetDays !== DEFAULT_TOURNAMENT_PRESET.days) {
        return adaptSportScheduleForDays(cloned, targetDays, DEFAULT_TOURNAMENT_PRESET.days);
      }
      return cloned;
    });
  }

  const sports = defaultSportsJson as Array<{
    id: string;
    name: string;
    minutes?: number;
    buffer?: number;
    venues?: { male: Venue[]; female: Venue[] };
  }>;
  return sports.map((s) => ({
    sportId: s.id,
    name: s.name,
    maleEnabled: true,
    femaleEnabled: s.id !== "football" && s.id !== "basketball",
    matchDurationMinutes: s.minutes || 30,
    bufferMinutes: s.buffer || 5,
    maxOvers: s.id === "cricket" ? 6 : undefined,
    halvesMinutes: s.id === "football" ? 15 : undefined,
    venues: s.venues
      ? { male: [...s.venues.male], female: [...s.venues.female] }
      : { male: [], female: [] },
    dayTimings: defaultTimings ? defaultTimings.map((timing) => ({ ...timing })) : undefined,
  }));
}

export function getDefaultDayTimings(daysCount = DEFAULT_TOURNAMENT_PRESET.days || 7): DayTiming[] {
  const presetTimings = DEFAULT_TOURNAMENT_PRESET.dayTimings ?? [];
  const timings: DayTiming[] = [];
  for (let d = 1; d <= daysCount; d++) {
    const presetMatch = presetTimings.find((entry) => entry.day === d);
    const startMinutes = presetMatch ? presetMatch.startMinutes : d === 1 ? 750 : 630;
    const endMinutes = presetMatch ? presetMatch.endMinutes : 980;
    const label = presetMatch?.label ?? (
      d === daysCount
        ? `Day ${d}${daysCount <= 5 ? " (Final Day / Knockout Matches)" : " (Finals Day)"}`
        : d === 1
          ? `Day 1 (Opening & Day 1)`
          : `Day ${d}`
    );
    timings.push({ day: d, startMinutes, endMinutes, label });
  }
  return timings;
}

import { fetchTournamentsFromSupabase, syncTournamentsToSupabase } from "./supabase-store";
import { PersistenceUnavailableError } from "./content-store";

let inMemoryTournaments: Tournament[] | null = null;
let lastRemoteTournamentsFetchAt = 0;
let inFlightTournamentsFetch: Promise<Tournament[]> | null = null;
const TOURNAMENTS_REMOTE_TTL_MS = 3000;

export function getAllTournaments(): Tournament[] {
  if (inMemoryTournaments) return inMemoryTournaments;
  try {
    if (fs.existsSync(TOURNAMENTS_PATH)) {
      const data: unknown = JSON.parse(fs.readFileSync(TOURNAMENTS_PATH, "utf-8"));
      if (Array.isArray(data)) {
        inMemoryTournaments = data as Tournament[];
        return inMemoryTournaments;
      }
    }
  } catch (err) {
    console.error("Error reading tournaments-store:", err);
  }
  return [];
}

export function hasTournamentStoreFile(): boolean {
  return inMemoryTournaments !== null || fs.existsSync(TOURNAMENTS_PATH);
}

function writeTournamentsToDisk(tournaments: Tournament[]): boolean {
  try {
    fs.writeFileSync(TOURNAMENTS_PATH, JSON.stringify(tournaments, null, 2), "utf-8");
    return true;
  } catch (err: unknown) {
    const errorMsg = err instanceof Error ? err.message : String(err);
    if (!errorMsg.includes("EROFS") && !errorMsg.includes("read-only")) {
      console.warn("Could not write to local tournaments-store.json:", errorMsg);
    }
    return false;
  }
}

export function saveAllTournaments(tournaments: Tournament[]): void {
  inMemoryTournaments = tournaments;
  lastRemoteTournamentsFetchAt = Date.now();
  writeTournamentsToDisk(tournaments);
  syncTournamentsToSupabase(tournaments).catch((err) => {
    console.warn("Could not sync tournaments to Supabase:", err);
  });
}

export async function saveAllTournamentsAsync(tournaments: Tournament[]): Promise<void> {
  inMemoryTournaments = tournaments;
  lastRemoteTournamentsFetchAt = Date.now();
  const localSaved = writeTournamentsToDisk(tournaments);
  const remoteSaved = await syncTournamentsToSupabase(tournaments);
  if (!localSaved && !remoteSaved) {
    throw new PersistenceUnavailableError();
  }
}

export async function getAllTournamentsAsync(): Promise<Tournament[]> {
  if (
    inMemoryTournaments &&
    Date.now() - lastRemoteTournamentsFetchAt < TOURNAMENTS_REMOTE_TTL_MS
  ) {
    return inMemoryTournaments;
  }
  if (inFlightTournamentsFetch) {
    return inFlightTournamentsFetch;
  }

  inFlightTournamentsFetch = (async () => {
    try {
      const remote = await fetchTournamentsFromSupabase();
      lastRemoteTournamentsFetchAt = Date.now();
      if (remote) {
        inMemoryTournaments = remote;
        return remote;
      }
      return getAllTournaments();
    } finally {
      inFlightTournamentsFetch = null;
    }
  })();

  return inFlightTournamentsFetch;
}

export function getActiveTournament(): Tournament | null {
  const list = getAllTournaments();
  // Live tournament takes precedence, otherwise registration, otherwise draft
  const live = list.find((t) => t.status === "live");
  if (live) return live;
  const reg = list.find((t) => t.status === "registration");
  if (reg) return reg;
  return list[0] ?? null;
}

export function getLiveTournament(): Tournament | null {
  const list = getAllTournaments();
  return list.find((t) => t.status === "live") ?? null;
}

export function getTournamentById(id: string): Tournament | null {
  const list = getAllTournaments();
  return list.find((t) => t.id === id) ?? null;
}

function applyCreateTournament(data: Partial<Tournament>): { list: Tournament[]; created: Tournament } {
  const list = getAllTournaments();
  const id = data.id || `tourn-${Date.now()}`;
  if (list.some((tournament) => tournament.id === id)) {
    throw new Error(`Tournament ${id} already exists.`);
  }
  const days = data.days || DEFAULT_TOURNAMENT_PRESET.days || 7;
  const dayTimings = data.dayTimings && data.dayTimings.length > 0 ? data.dayTimings : getDefaultDayTimings(days);
  const rawSports =
    data.sports && data.sports.length > 0
      ? data.sports
      : getDefaultSportsConfig(dayTimings, data.classes);
  const sports = rawSports.map((s) => ({
    ...s,
    dayTimings: s.dayTimings && s.dayTimings.length > 0 ? s.dayTimings : dayTimings.map((t) => ({ ...t })),
  }));

  const newTourn: Tournament = {
    id,
    name: data.name || "DCS Annual Sports Gala",
    session: data.session || "Fall 2026",
    edition: data.edition,
    status: data.status ?? "draft",
    days,
    startDate: data.startDate || new Date().toISOString().split("T")[0],
    dayStartTime: data.dayStartTime,
    dayEndTime: data.dayEndTime,
    venue: data.venue,
    description: data.description,
    dayTimings,
    sports,
    classes: data.classes || [],
    announcementText: data.announcementText || "",
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    endDate: data.endDate,
  };

  list.push(newTourn);
  return { list, created: newTourn };
}

export function createTournament(data: Partial<Tournament>): Tournament {
  const { list, created } = applyCreateTournament(data);
  saveAllTournaments(list);
  return created;
}

export async function createTournamentAsync(data: Partial<Tournament>): Promise<Tournament> {
  await getAllTournamentsAsync();
  const { list, created } = applyCreateTournament(data);
  await saveAllTournamentsAsync(list);
  return created;
}

function applyUpdateTournament(id: string, data: Partial<Tournament>): { list: Tournament[]; updated: Tournament | null } {
  const list = getAllTournaments();
  const idx = list.findIndex((t) => t.id === id);
  if (idx === -1) return { list, updated: null };

  const baseTimings = data.dayTimings ?? list[idx].dayTimings ?? getDefaultDayTimings(data.days ?? list[idx].days);
  const normalizedSports = data.sports
    ? data.sports.map((s) => ({
      ...s,
      dayTimings: s.dayTimings && s.dayTimings.length > 0 ? s.dayTimings : baseTimings.map((t) => ({ ...t })),
    }))
    : list[idx].sports;

  list[idx] = {
    ...list[idx],
    ...data,
    ...(data.sports ? { sports: normalizedSports } : {}),
    updatedAt: new Date().toISOString(),
  };

  return { list, updated: list[idx] };
}

export function updateTournament(id: string, data: Partial<Tournament>): Tournament | null {
  const { list, updated } = applyUpdateTournament(id, data);
  if (!updated) return null;
  saveAllTournaments(list);
  return updated;
}

export async function updateTournamentAsync(id: string, data: Partial<Tournament>): Promise<Tournament | null> {
  await getAllTournamentsAsync();
  const { list, updated } = applyUpdateTournament(id, data);
  if (!updated) return null;
  await saveAllTournamentsAsync(list);
  return updated;
}

export function deleteTournament(id: string): boolean {
  const list = getAllTournaments();
  const filtered = list.filter((t) => t.id !== id);
  if (filtered.length === list.length) return false;
  saveAllTournaments(filtered);
  return true;
}

export async function deleteTournamentAsync(id: string): Promise<boolean> {
  await getAllTournamentsAsync();
  const list = getAllTournaments();
  const filtered = list.filter((t) => t.id !== id);
  if (filtered.length === list.length) return false;
  await saveAllTournamentsAsync(filtered);
  return true;
}

function applySetTournamentStatus(id: string, status: TournamentStatus): { list: Tournament[]; updated: Tournament | null } {
  const list = getAllTournaments();
  const idx = list.findIndex((t) => t.id === id);
  if (idx === -1) return { list, updated: null };

  if (!["draft", "registration", "live", "completed"].includes(status)) {
    throw new Error(`Invalid tournament status: ${status}`);
  }

  // Keep a single current tournament so public pages and the schedule agree.
  if (status === "live" || status === "completed") {
    list.forEach((t) => {
      if (t.id !== id && (t.status === "live" || t.status === "registration")) {
        t.status = "completed";
      }
    });
  } else if (status === "registration") {
    list.forEach((t) => {
      if (t.id !== id) {
        if (t.status === "live") t.status = "completed";
        if (t.status === "registration") t.status = "draft";
      }
    });
  }

  list[idx].status = status;
  list[idx].updatedAt = new Date().toISOString();
  return { list, updated: list[idx] };
}

export function setTournamentStatus(id: string, status: TournamentStatus): Tournament | null {
  const { list, updated } = applySetTournamentStatus(id, status);
  if (!updated) return null;
  saveAllTournaments(list);
  return updated;
}

export async function setTournamentStatusAsync(id: string, status: TournamentStatus): Promise<Tournament | null> {
  await getAllTournamentsAsync();
  const { list, updated } = applySetTournamentStatus(id, status);
  if (!updated) return null;
  await saveAllTournamentsAsync(list);
  return updated;
}

function applySyncTournamentFromConfig(
  config: {
    id: string;
    name: string;
    session: string;
    edition?: string;
    status: "upcoming" | "live" | "completed";
    startDate: string;
    endDate: string;
    days: number;
    dayStartTime: string;
    dayEndTime: string;
    dayTimings: Array<{ day: number; startTime: string; endTime: string }>;
    venue: string;
    description: string;
    announcementNotice: string;
  },
  classIds: string[]
): { list: Tournament[]; synced: Tournament } {
  const existing = getTournamentById(config.id);
  const toMinutes = (time: string) => {
    const [hours, minutes] = time.split(":").map(Number);
    return hours * 60 + minutes;
  };
  const currentStatus: TournamentStatus =
    config.status === "live"
      ? "live"
      : config.status === "completed"
        ? "completed"
        : "registration";
  const dayTimings = config.dayTimings.map((timing) => ({
    day: timing.day,
    startMinutes: toMinutes(timing.startTime),
    endMinutes: toMinutes(timing.endTime),
  }));
  const sports = existing?.sports?.map((sport) =>
    adaptSportScheduleForDays(sport, config.days, existing.days, classIds.length)
  ) ?? getDefaultSportsConfig(dayTimings);
  const details: Partial<Tournament> = {
    id: config.id,
    name: config.name,
    session: config.session,
    edition: config.edition,
    status: currentStatus,
    startDate: config.startDate,
    endDate: config.endDate,
    days: config.days,
    dayStartTime: config.dayStartTime,
    dayEndTime: config.dayEndTime,
    dayTimings,
    venue: config.venue,
    description: config.description,
    announcementText: config.announcementNotice,
    sports,
    classes: classIds,
    createdAt: existing?.createdAt ?? new Date().toISOString(),
  };
  const firstStep = existing
    ? applyUpdateTournament(config.id, details)
    : (() => {
      const res = applyCreateTournament(details);
      return { list: res.list, updated: res.created };
    })();
  if (!firstStep.updated) {
    throw new Error(`Could not synchronize tournament ${config.id}.`);
  }
  inMemoryTournaments = firstStep.list;
  if (currentStatus === "registration" || currentStatus === "live") {
    const secondStep = applySetTournamentStatus(config.id, currentStatus);
    if (secondStep.updated) {
      return { list: secondStep.list, synced: secondStep.updated };
    }
  }
  return { list: firstStep.list, synced: firstStep.updated };
}

export function syncTournamentFromConfig(
  config: Parameters<typeof applySyncTournamentFromConfig>[0],
  classIds: string[]
): Tournament {
  const { list, synced } = applySyncTournamentFromConfig(config, classIds);
  saveAllTournaments(list);
  return synced;
}

export async function syncTournamentFromConfigAsync(
  config: Parameters<typeof applySyncTournamentFromConfig>[0],
  classIds: string[]
): Promise<Tournament> {
  await getAllTournamentsAsync();
  const { list, synced } = applySyncTournamentFromConfig(config, classIds);
  await saveAllTournamentsAsync(list);
  return synced;
}
