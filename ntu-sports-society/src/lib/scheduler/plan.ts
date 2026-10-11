import type { Feed, Match, Settings, Sport } from "../types";
import { abs, isBlocked, isTeamOk, isVenueFree } from "./constraints";

export interface SlotResult {
  day: number;
  start: number;
  venueId: string;
}

export class Schedule {
  matches: Match[] = [];
  byId = new Map<string, Match>();
  byVenue = new Map<string, Match[]>();
  byTeam = new Map<string, Match[]>();
  dependents = new Map<string, { m: Match; side: 0 | 1 }>();
  sports: Map<string, Sport>;
  config: Settings;

  constructor(
    sports: Sport[],
    matches: Match[] = [],
    config: Settings = {
      dayStart: 600,
      dayEnd: 980,
      days: 5,
      maxDay: 7,
      minRest: 60,
      crossRest: 60,
      step: 5,
      seed: 2026,
      blackouts: [],
    }
  ) {
    this.sports = new Map(sports.map((s) => [s.id, s]));
    this.config = config;
    for (const m of matches) {
      this.add(m);
    }
  }

  add(m: Match) {
    this.matches.push(m);
    this.byId.set(m.id, m);
    m.feeders.forEach((f, i) => {
      if ("match" in f) {
        this.dependents.set(f.match, { m, side: i as 0 | 1 });
      }
    });
    if (m.venueId) {
      this.indexVenue(m);
    }
    for (const t of [m.home, m.away]) {
      if (t) this.indexTeam(t, m);
    }
  }

  clone(): Schedule {
    return new Schedule(
      [...this.sports.values()],
      this.matches.map((m) => ({
        ...m,
        feeders: [...m.feeders] as [Feed, Feed],
      })),
      { ...this.config }
    );
  }

  private indexVenue(m: Match) {
    const list = this.byVenue.get(m.venueId) ?? [];
    if (!list.includes(m)) list.push(m);
    this.byVenue.set(m.venueId, list);
  }

  private indexTeam(team: string, m: Match) {
    const list = this.byTeam.get(team) ?? [];
    if (!list.includes(m)) list.push(m);
    this.byTeam.set(team, list);
  }

  setSlot(m: Match, day: number, start: number, venueId: string) {
    if (m.venueId) {
      this.byVenue.set(
        m.venueId,
        (this.byVenue.get(m.venueId) ?? []).filter((x) => x !== m)
      );
    }
    m.day = day;
    m.start = start;
    m.end = start + (this.sports.get(m.sportId)?.minutes ?? 30);
    m.venueId = venueId;
    this.indexVenue(m);
  }

  setTeam(m: Match, side: 0 | 1, team: string) {
    if (side === 0) m.home = team;
    else m.away = team;
    this.indexTeam(team, m);
  }

  gate(m: Match): number {
    const sport = this.sports.get(m.sportId);
    if (!sport) return 1;
    const roundIdx = 5 - m.rounds + m.round;
    return sport.startDay[roundIdx] ?? 1;
  }

  teamOk(team: string, m: Match, day: number, start: number, end: number): boolean {
    const matches = this.byTeam.get(team) ?? [];
    return isTeamOk(team, m, day, start, end, matches, this.config);
  }

  teamsOk(m: Match, day = m.day, start = m.start, end = m.end): boolean {
    return [m.home, m.away].every((t) => !t || this.teamOk(t, m, day, start, end));
  }

  venueFree(venueId: string, m: Match, day: number, start: number, end: number): boolean {
    const matches = this.byVenue.get(venueId) ?? [];
    return isVenueFree(venueId, m, day, start, end, matches, this.sports);
  }

  feederEnd(m: Match): number {
    let e = 0;
    const minRest = this.config.minRest ?? 60;
    for (const f of m.feeders) {
      if ("match" in f) {
        const fm = this.byId.get(f.match);
        if (fm && fm.venueId) {
          e = Math.max(e, abs(fm.day, fm.end));
        }
      }
    }
    return e ? e + minRest : 0;
  }

  /**
   * Earliest valid slot not before `notBefore` (absolute minutes).
   */
  findSlot(m: Match, notBefore: number): SlotResult | null {
    const sport = this.sports.get(m.sportId)!;
    const pool = sport.venues[m.gender] || [];
    const minDay = Math.max(1, this.gate(m));
    const maxDay = this.config.maxDay ?? 7;
    const step = this.config.step ?? 5;

    for (let day = minDay; day <= maxDay; day++) {
      for (
        let start = this.config.dayStart;
        start + sport.minutes <= this.config.dayEnd;
        start += step
      ) {
        const end = start + sport.minutes;
        if (abs(day, start) < notBefore || isBlocked(day, start, end, this.config.blackouts)) {
          continue;
        }
        if (!this.teamsOk(m, day, start, end)) {
          continue;
        }
        for (const v of pool) {
          if (this.venueFree(v.id, m, day, start, end)) {
            return { day, start, venueId: v.id };
          }
        }
      }
    }
    return null;
  }

  /**
   * Places every match round by round in earliest valid slot.
   */
  placeAll(sportOrder: string[]): void {
    const order = [...this.matches].sort(
      (a, b) =>
        a.round - b.round ||
        sportOrder.indexOf(a.sportId) - sportOrder.indexOf(b.sportId) ||
        (a.gender === b.gender ? 0 : a.gender === "male" ? -1 : 1) ||
        a.index - b.index
    );

    for (const m of order) {
      const s = this.findSlot(m, this.feederEnd(m));
      if (!s) {
        throw new Error(`cannot place match ${m.id}`);
      }
      this.setSlot(m, s.day, s.start, s.venueId);
    }
  }
}
