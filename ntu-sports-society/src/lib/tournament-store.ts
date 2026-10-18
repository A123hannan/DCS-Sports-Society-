import fs from "fs";
import path from "path";
import { Tournament, TournamentSport, TournamentStatus, DayTiming, Venue } from "./types";
import defaultSportsJson from "@/data/sports.json";

const TOURNAMENTS_PATH = path.join(process.cwd(), "src", "data", "tournaments-store.json");

export function getDefaultSportsConfig(): TournamentSport[] {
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
    femaleEnabled: true,
    matchDurationMinutes: s.minutes || 30,
    bufferMinutes: s.buffer || 5,
    maxOvers: s.id === "cricket" ? 6 : undefined,
    halvesMinutes: s.id === "football" ? 15 : undefined,
    venues: s.venues
      ? { male: [...s.venues.male], female: [...s.venues.female] }
      : { male: [], female: [] },
  }));
}

export function getDefaultDayTimings(daysCount = 5): DayTiming[] {
  const timings: DayTiming[] = [];
  for (let d = 1; d <= daysCount; d++) {
    // Day 1 starts at 11:30 AM (690 min) after inauguration
    // Other days start at 9:00 AM (540 min)
    const startMinutes = d === 1 ? 690 : 540;
    const endMinutes = 980; // 4:20 PM
    const label = d === daysCount
      ? `Day ${d} (Finals Day)`
      : d === 1
      ? `Day 1 (Opening & Day 1)`
      : `Day ${d}`;
    timings.push({ day: d, startMinutes, endMinutes, label });
  }
  return timings;
}

export function getAllTournaments(): Tournament[] {
  if (!fs.existsSync(TOURNAMENTS_PATH)) return [];
  const data: unknown = JSON.parse(fs.readFileSync(TOURNAMENTS_PATH, "utf-8"));
  if (!Array.isArray(data)) {
    throw new Error("Tournament store must contain a JSON array.");
  }
  return data as Tournament[];
}

export function hasTournamentStoreFile(): boolean {
  return fs.existsSync(TOURNAMENTS_PATH);
}

export function saveAllTournaments(tournaments: Tournament[]): void {
  fs.writeFileSync(TOURNAMENTS_PATH, JSON.stringify(tournaments, null, 2), "utf-8");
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

export function createTournament(data: Partial<Tournament>): Tournament {
  const list = getAllTournaments();
  const id = data.id || `tourn-${Date.now()}`;
  if (list.some((tournament) => tournament.id === id)) {
    throw new Error(`Tournament ${id} already exists.`);
  }
  const days = data.days || 5;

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
    dayTimings: data.dayTimings && data.dayTimings.length > 0 ? data.dayTimings : getDefaultDayTimings(days),
    sports: data.sports && data.sports.length > 0 ? data.sports : getDefaultSportsConfig(),
    classes: data.classes || [],
    announcementText: data.announcementText || "",
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    endDate: data.endDate,
  };

  list.push(newTourn);
  saveAllTournaments(list);
  return newTourn;
}

export function updateTournament(id: string, data: Partial<Tournament>): Tournament | null {
  const list = getAllTournaments();
  const idx = list.findIndex((t) => t.id === id);
  if (idx === -1) return null;

  list[idx] = {
    ...list[idx],
    ...data,
    updatedAt: new Date().toISOString(),
  };

  saveAllTournaments(list);
  return list[idx];
}

export function deleteTournament(id: string): boolean {
  const list = getAllTournaments();
  const filtered = list.filter((t) => t.id !== id);
  if (filtered.length === list.length) return false;
  saveAllTournaments(filtered);
  return true;
}

export function setTournamentStatus(id: string, status: TournamentStatus): Tournament | null {
  const list = getAllTournaments();
  const idx = list.findIndex((t) => t.id === id);
  if (idx === -1) return null;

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
  saveAllTournaments(list);
  return list[idx];
}

export function syncTournamentFromConfig(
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
): Tournament {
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
    dayTimings: config.dayTimings.map((timing) => ({
      day: timing.day,
      startMinutes: toMinutes(timing.startTime),
      endMinutes: toMinutes(timing.endTime),
    })),
    venue: config.venue,
    description: config.description,
    announcementText: config.announcementNotice,
    sports: existing?.sports ?? getDefaultSportsConfig(),
    classes: existing?.classes.length ? existing.classes : classIds,
    createdAt: existing?.createdAt ?? new Date().toISOString(),
  };
  const synced = existing
    ? updateTournament(config.id, details)
    : createTournament(details);
  if (!synced) {
    throw new Error(`Could not synchronize tournament ${config.id}.`);
  }
  return currentStatus === "registration" || currentStatus === "live"
    ? setTournamentStatus(config.id, currentStatus) ?? synced
    : synced;
}
