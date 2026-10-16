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
  try {
    if (fs.existsSync(TOURNAMENTS_PATH)) {
      const raw = fs.readFileSync(TOURNAMENTS_PATH, "utf-8");
      const data = JSON.parse(raw);
      if (Array.isArray(data)) return data;
    }
  } catch (err) {
    console.error("Error reading tournaments-store:", err);
  }
  return [];
}

export function saveAllTournaments(tournaments: Tournament[]): void {
  try {
    fs.writeFileSync(TOURNAMENTS_PATH, JSON.stringify(tournaments, null, 2), "utf-8");
  } catch (err) {
    console.error("Error saving tournaments-store:", err);
  }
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
  const days = data.days || 5;

  const newTourn: Tournament = {
    id,
    name: data.name || "DCS Annual Sports Gala",
    session: data.session || "Fall 2026",
    status: (data.status as TournamentStatus) || "draft",
    days,
    startDate: data.startDate || new Date().toISOString().split("T")[0],
    dayTimings: data.dayTimings && data.dayTimings.length > 0 ? data.dayTimings : getDefaultDayTimings(days),
    sports: data.sports && data.sports.length > 0 ? data.sports : getDefaultSportsConfig(),
    classes: data.classes || [],
    announcementText: data.announcementText || "",
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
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

  // If going live, set any other live tournament to completed or registration
  if (status === "live") {
    list.forEach((t) => {
      if (t.id !== id && t.status === "live") {
        t.status = "completed";
      }
    });
  }

  list[idx].status = status;
  list[idx].updatedAt = new Date().toISOString();
  saveAllTournaments(list);
  return list[idx];
}
