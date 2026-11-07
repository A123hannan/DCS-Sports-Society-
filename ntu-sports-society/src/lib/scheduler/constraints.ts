import type { Match, Settings, Sport } from "../types";

export const abs = (day: number, min: number): number => (day - 1) * 1440 + min;

export const hhmm = (min: number): string =>
  `${String(Math.floor(min / 60)).padStart(2, "0")}:${String(min % 60).padStart(2, "0")}`;

export function formatTime12Hour(min: number): string {
  const normalized = ((min % 1440) + 1440) % 1440;
  const hour24 = Math.floor(normalized / 60);
  const hour12 = hour24 % 12 || 12;
  const minute = String(normalized % 60).padStart(2, "0");
  return `${hour12}:${minute} ${hour24 < 12 ? "AM" : "PM"}`;
}

export function isTeamOk(
  team: string,
  m: Match,
  day: number,
  start: number,
  end: number,
  byTeamMatches: Match[],
  settings: Settings
): boolean {
  const s1 = abs(day, start);
  const e1 = abs(day, end);
  const minRest = settings.minRest ?? settings.restSameSport ?? 60;
  const crossRest = settings.crossRest ?? settings.restCrossSport ?? 60;

  for (const o of byTeamMatches) {
    if (o.id === m.id || !o.venueId) continue;
    const s2 = abs(o.day, o.start);
    const e2 = abs(o.day, o.end);
    const rest = o.sportId === m.sportId ? minRest : crossRest;
    if (!(s1 >= e2 + rest || e1 + rest <= s2)) {
      return false;
    }
  }
  return true;
}

export function isVenueFree(
  venueId: string,
  m: Match,
  day: number,
  start: number,
  end: number,
  byVenueMatches: Match[],
  sportsMap: Map<string, Sport>
): boolean {
  const sport = sportsMap.get(m.sportId);
  const b = sport?.buffer ?? 5;

  for (const o of byVenueMatches) {
    if (o.id === m.id || o.day !== day) continue;
    const otherSport = sportsMap.get(o.sportId);
    const ob = otherSport?.buffer ?? 5;
    const bb = Math.max(b, ob);
    if (start < o.end + bb && o.start < end + bb) {
      return false;
    }
  }
  return true;
}

export function isBlocked(
  day: number,
  start: number,
  end: number,
  blackouts: Settings["blackouts"] = []
): boolean {
  return blackouts.some((x) => {
    const s = typeof x.start === "number" ? x.start : parseInt(x.start, 10);
    const e = typeof x.end === "number" ? x.end : parseInt(x.end, 10);
    return (x.day === undefined || x.day === day) && start < e && s < end;
  });
}
