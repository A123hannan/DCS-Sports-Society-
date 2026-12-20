import type { Match, Settings, Sport } from "../types";
import { abs } from "./constraints";

export interface Violation {
  rule: "H1" | "H2" | "H3" | "H4" | "H5" | "H6" | "H7" | "F1" | "F2";
  ids: string[];
  message: string;
}

export function validateSchedule(
  matches: Match[],
  sports: Sport[],
  config: Settings
): Violation[] {
  const violations: Violation[] = [];
  const sportsMap = new Map(sports.map((s) => [s.id, s]));
  const byId = new Map(matches.map((m) => [m.id, m]));

  const minRest = config.minRest ?? config.restSameSport ?? 60;
  const crossRest = config.crossRest ?? config.restCrossSport ?? 60;
  const dayWindows = new Map((config.dayWindows ?? []).map((window) => [window.day, window]));

  // H4-H7: Time windows, duration, and blackouts
  for (const m of matches) {
    if (!m.venueId) continue;
    const sport = sportsMap.get(m.sportId);
    if (sport && m.end - m.start !== sport.minutes) {
      violations.push({
        rule: "H6",
        ids: [m.id],
        message: `${m.id} must last ${sport.minutes} minutes.`,
      });
    }

    const isFinal = !m.isExhibition && m.round >= 0 && m.round === m.rounds - 1;
    if (
      (isFinal && m.day !== config.days) ||
      (config.days > 5 && !isFinal && m.day === config.days)
    ) {
      violations.push({
        rule: "F2",
        ids: [m.id],
        message: isFinal
          ? `${m.id} final must be scheduled on the last tournament day (${config.days}).`
          : `${m.id} is not a final and cannot be scheduled on the last tournament day (${config.days}).`,
      });
    }

    const window = dayWindows.get(m.day);
    const start = window?.start ?? config.dayStart;
    const end = window?.end ?? config.dayEnd;
    if (m.start < start || m.end > end || m.day < 1 || m.day > (config.maxDay ?? config.days)) {
      violations.push({
        rule: "H4",
        ids: [m.id],
        message: `${m.id} outside the day window (${start}-${end}) on day ${m.day}: ${m.start}-${m.end}`,
      });
    }

    const sportWindows =
      sport?.genderDayWindows?.[m.gender] ??
      sport?.dayWindows ??
      config.sportDayWindows?.[m.sportId];
    const sportWindow = sportWindows?.find((w) => w.day === m.day);
    if (sportWindow) {
      if (m.start < sportWindow.start || m.end > sportWindow.end) {
        violations.push({
          rule: "H5",
          ids: [m.id],
          message: `${m.id} (${m.sportId}) outside sport operating window (${sportWindow.start}-${sportWindow.end}) on day ${m.day}: ${m.start}-${m.end}`,
        });
      }
    }

    const minSportStart = config.sportMinStartTime?.[m.sportId];
    if (minSportStart !== undefined && m.start < minSportStart) {
      violations.push({
        rule: "H5",
        ids: [m.id],
        message: `${m.id} (${m.sportId}) starts at ${m.start} min before required start time ${minSportStart} min (1:00 PM)`,
      });
    }
    for (const blackout of config.blackouts) {
      const blackoutStart = typeof blackout.start === "number" ? blackout.start : Number(blackout.start);
      const blackoutEnd = typeof blackout.end === "number" ? blackout.end : Number(blackout.end);
      if (
        (blackout.day === undefined || blackout.day === m.day) &&
        m.start < blackoutEnd &&
        blackoutStart < m.end
      ) {
        violations.push({
          rule: "H7",
          ids: [m.id],
          message: `${m.id} overlaps blackout "${blackout.label}" on day ${m.day}`,
        });
      }
    }
  }

  // H3: Venue overlap check
  const byVenue = new Map<string, Match[]>();
  for (const m of matches) {
    if (!m.venueId) continue;
    const l = byVenue.get(m.venueId) ?? [];
    l.push(m);
    byVenue.set(m.venueId, l);
  }

  for (const [vid, list] of byVenue) {
    const sorted = [...list].sort((a, b) => abs(a.day, a.start) - abs(b.day, b.start));
    for (let i = 1; i < sorted.length; i++) {
      const p = sorted[i - 1];
      const c = sorted[i];
      const pBuffer = sportsMap.get(p.sportId)?.buffer ?? 5;
      const cBuffer = sportsMap.get(c.sportId)?.buffer ?? 5;
      const buffer = Math.max(pBuffer, cBuffer);
      if (abs(c.day, c.start) < abs(p.day, p.end) + buffer) {
        violations.push({
          rule: "H3",
          ids: [p.id, c.id],
          message: `Venue ${vid} double-booked between ${p.id} and ${c.id}`,
        });
      }
    }
  }

  // H1 and H2: Team overlaps and rest gaps
  const byTeam = new Map<string, Match[]>();
  for (const m of matches) {
    if (!m.venueId) continue;
    for (const t of [m.home, m.away]) {
      if (t) {
        const l = byTeam.get(t) ?? [];
        l.push(m);
        byTeam.set(t, l);
      }
    }
  }

  for (const [team, list] of byTeam) {
    const sorted = list.sort((a, b) => abs(a.day, a.start) - abs(b.day, b.start));
    for (let i = 1; i < sorted.length; i++) {
      const prev = sorted[i - 1];
      const curr = sorted[i];
      const gap = abs(curr.day, curr.start) - abs(prev.day, prev.end);
      if (gap < 0) {
        violations.push({
          rule: "H1",
          ids: [prev.id, curr.id],
          message: `Team ${team} scheduled in two matches at once: ${prev.id} and ${curr.id}`,
        });
      } else {
        const requiredRest = prev.sportId === curr.sportId ? minRest : crossRest;
        if (gap < requiredRest) {
          violations.push({
            rule: "H2",
            ids: [prev.id, curr.id],
            message: `Team ${team} rests only ${gap} min (required ${requiredRest} min) between ${prev.id} and ${curr.id}`,
          });
        }
      }
    }
  }

  // F1: Feeder sequence rest
  for (const m of matches) {
    if (!m.venueId) continue;
    for (const f of m.feeders) {
      if ("match" in f) {
        const fm = byId.get(f.match);
        if (fm && fm.venueId) {
          if (abs(m.day, m.start) < abs(fm.day, fm.end) + minRest) {
            violations.push({
              rule: "F1",
              ids: [fm.id, m.id],
              message: `${m.id} starts before ${fm.id} winner has rested (min ${minRest} min)`,
            });
          }
        }
      }
    }
  }

  return violations;
}
