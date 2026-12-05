import type { Feed, Match } from "../types";
import { rng } from "./bracket";
import { abs } from "./constraints";
import { Schedule } from "./plan";
import { validateSchedule, type Violation } from "./validate";

export interface Resolution {
  matchId: string;
  plannedDay: number;
  plannedStart: number;
  day: number;
  start: number;
  venueId: string;
  deltaMinutes: number;
}

export interface SimulationResult {
  schedule: Schedule;
  resolutions: Resolution[];
  unresolved: number;
  unresolvedMatchIds: string[];
  late: number;
  lastDay: number;
  lastEnd: number;
  notPlayed: number;
  violations: Violation[];
}

export function simulateLive(planner: Schedule, seed: number): SimulationResult {
  const r = rng(seed);
  const s = new Schedule(
    [...planner.sports.values()],
    planner.matches.map((m) => {
      const c: Match = {
        ...m,
        feeders: [...m.feeders] as [Feed, Feed],
        planned: { day: m.day, start: m.start, venueId: m.venueId },
      };
      if (m.round > 0) {
        c.home = "team" in m.feeders[0] ? m.feeders[0].team : null;
        c.away = "team" in m.feeders[1] ? m.feeders[1].team : null;
        c.venueId = "";
        c.day = 0;
        c.start = 0;
        c.end = 0;
      }
      return c;
    }),
    planner.config
  );

  const queue = new Set(s.matches.filter((m) => m.venueId).map((m) => m.id));
  const resolutions: Resolution[] = [];
  const unresolvedMatchIds: string[] = [];
  let unresolved = 0;

  const place = (d: Match) => {
    const p = d.planned!;
    const notBefore = Math.max(abs(p.day, p.start), s.feederEnd(d));
    const isFinal = d.round === d.rounds - 1;
    const latestDay = isFinal ? s.config.days : s.config.days - 1;
    const f = s.findEarliestSlot(d, notBefore, latestDay, p.day);
    if (!f) {
      unresolved++;
      unresolvedMatchIds.push(d.id);
      return;
    }
    s.setSlot(d, f.day, f.start, f.venueId);
    queue.add(d.id);
    resolutions.push({
      matchId: d.id,
      plannedDay: p.day,
      plannedStart: p.start,
      ...f,
      deltaMinutes: abs(f.day, f.start) - abs(p.day, p.start),
    });
  };

  for (const match of s.matches) {
    if (match.round > 0 && match.home && match.away) {
      place(match);
    }
  }

  while (queue.size) {
    let m: Match | null = null;
    for (const id of queue) {
      const c = s.byId.get(id)!;
      if (
        !m ||
        abs(c.day, c.start) < abs(m.day, m.start) ||
        (abs(c.day, c.start) === abs(m.day, m.start) && c.id < m.id)
      ) {
        m = c;
      }
    }
    const mm = m!;
    queue.delete(mm.id);
    mm.winner = r() < 0.5 ? mm.home : mm.away;
    mm.status = "finished";

    const d = s.dependents.get(mm.id);
    if (d) {
      s.setTeam(d.m, d.side, mm.winner!);
      if (d.m.home && d.m.away) {
        place(d.m);
      }
    }
  }

  const placed = s.matches.filter((m) => m.venueId);
  const violations = validateSchedule(s.matches, [...s.sports.values()], s.config);

  return {
    schedule: s,
    resolutions,
    unresolved,
    unresolvedMatchIds,
    late: placed.filter((m) => m.day > s.config.days).length,
    lastDay: placed.length ? Math.max(...placed.map((m) => m.day)) : 0,
    lastEnd: placed.length
      ? Math.max(
          ...placed
            .filter((m) => m.day === Math.max(...placed.map((x) => x.day)))
            .map((m) => m.end)
        )
      : 0,
    notPlayed: s.matches.filter((m) => m.status !== "finished").length,
    violations,
  };
}
