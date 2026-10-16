import fs from "fs";
import path from "path";
import { loadPortalContent } from "@/lib/content-store";
import { Match } from "./types";

const SCHEDULE_PATH = path.join(process.cwd(), "src", "data", "schedule-store.json");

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
    dayTimings: config.dayTimings,
  });
}

export function getStoredMatches(): Match[] {
  try {
    if (fs.existsSync(SCHEDULE_PATH)) {
      const raw = fs.readFileSync(SCHEDULE_PATH, "utf-8");
      const parsed = JSON.parse(raw);
      if (parsed && Array.isArray(parsed.matches) && isScheduleGenerated()) {
        return parsed.matches;
      }
    }
  } catch (err) {
    console.error("Error reading schedule-store:", err);
  }
  return [];
}

export function saveStoredMatches(matches: Match[], generatedFor?: string): void {
  const contents = generatedFor ? { matches, generatedFor } : matches;
  fs.writeFileSync(SCHEDULE_PATH, JSON.stringify(contents, null, 2), "utf-8");
}

export function clearStoredMatches(): void {
  if (fs.existsSync(SCHEDULE_PATH)) {
    fs.writeFileSync(SCHEDULE_PATH, "[]", "utf-8");
  }
}

export function isScheduleGenerated(expectedFingerprint?: string): boolean {
  try {
    if (!fs.existsSync(SCHEDULE_PATH)) return false;
    const parsed = JSON.parse(fs.readFileSync(SCHEDULE_PATH, "utf-8"));
    if (!parsed || !Array.isArray(parsed.matches) || parsed.matches.length === 0) {
      return false;
    }
    const expected = expectedFingerprint ?? getScheduleFingerprint(loadPortalContent().tournament);
    return parsed.generatedFor === expected;
  } catch (err) {
    console.error("Error checking generated schedule:", err);
    return false;
  }
}
