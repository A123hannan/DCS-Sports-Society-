import { CONFIG, Gender, Sport } from "./config";

export type Feed = { team: string } | { match: string };
export interface Match {
  id: string; sportId: string; gender: Gender;
  round: number; rounds: number; roundName: string; index: number;
  feeders: [Feed, Feed];
  home: string | null; away: string | null;
  venueId: string; day: number; start: number; end: number;   // start/end: minutes from midnight
  planned?: { day: number; start: number; venueId: string };   // provisional slot published before teams are known
  status: "scheduled" | "finished"; winner: string | null;
}
export interface Violation { rule: "H1" | "H2" | "H3" | "H4" | "F1"; ids: string[]; message: string }

export const abs = (day: number, min: number) => (day - 1) * 1440 + min;
export const hhmm = (min: number) => `${String(Math.floor(min / 60)).padStart(2, "0")}:${String(min % 60).padStart(2, "0")}`;

export function rng(seed: number) {
  return () => { seed |= 0; seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
function shuffle<T>(a: T[], r: () => number) { const x = [...a]; for (let i = x.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [x[i], x[j]] = [x[j], x[i]]; } return x; }

const NAMES = ["Round of 64", "Round of 32", "Round of 16", "Quarter-final", "Semi-final", "Final"];
const roundName = (round: number, rounds: number) => NAMES[NAMES.length - rounds + round];

/** Single-elimination bracket with byes (works for any team count >= 2). Slots are unplaced (venueId ""). */
export function buildBracket(sport: Sport, gender: Gender, teamIds: string[], r: () => number): Match[] {
  const order = shuffle(teamIds, r);
  let size = 1; while (size < order.length) size *= 2;
  const rounds = Math.log2(size);
  const empty = new Set<number>(); for (let k = 0; k < size - order.length; k++) empty.add(size - 1 - 2 * k);
  const slots: (string | null)[] = []; let t = 0;
  for (let s = 0; s < size; s++) slots.push(empty.has(s) ? null : order[t++]);
  const g = gender === "male" ? "m" : "f"; const out: Match[] = [];
  const mk = (round: number, index: number, a: Feed, b: Feed): Match => ({
    id: `${sport.id}-${g}-r${round + 1}-m${String(index + 1).padStart(2, "0")}`, sportId: sport.id, gender,
    round, rounds, roundName: roundName(round, rounds), index, feeders: [a, b],
    home: "team" in a ? a.team : null, away: "team" in b ? b.team : null,
    venueId: "", day: 0, start: 0, end: 0, status: "scheduled", winner: null });
  let feeds: Feed[] = [];
  for (let p = 0; p < size / 2; p++) {
    const a = slots[2 * p], b = slots[2 * p + 1];
    if (a && b) { const m = mk(0, p, { team: a }, { team: b }); out.push(m); feeds.push({ match: m.id }); }
    else feeds.push({ team: (a ?? b)! });
  }
  for (let rd = 1; rd < rounds; rd++) {
    const next: Feed[] = [];
    for (let i = 0; i < feeds.length / 2; i++) { const m = mk(rd, i, feeds[2 * i], feeds[2 * i + 1]); out.push(m); next.push({ match: m.id }); }
    feeds = next;
  }
  return out;
}

export class Schedule {
  matches: Match[] = []; byId = new Map<string, Match>();
  byVenue = new Map<string, Match[]>(); byTeam = new Map<string, Match[]>();
  dependents = new Map<string, { m: Match; side: 0 | 1 }>();
  sports: Map<string, Sport>;
  constructor(sports: Sport[], matches: Match[] = []) {
    this.sports = new Map(sports.map((s) => [s.id, s]));
    for (const m of matches) this.add(m);
  }
  add(m: Match) {
    this.matches.push(m); this.byId.set(m.id, m);
    m.feeders.forEach((f, i) => { if ("match" in f) this.dependents.set(f.match, { m, side: i as 0 | 1 }); });
    if (m.venueId) this.indexVenue(m);
    for (const t of [m.home, m.away]) if (t) this.indexTeam(t, m);
  }
  clone() { return new Schedule([...this.sports.values()], this.matches.map((m) => ({ ...m, feeders: [...m.feeders] as [Feed, Feed] }))); }
  private indexVenue(m: Match) { const l = this.byVenue.get(m.venueId) ?? []; l.push(m); this.byVenue.set(m.venueId, l); }
  private indexTeam(t: string, m: Match) { const l = this.byTeam.get(t) ?? []; if (!l.includes(m)) l.push(m); this.byTeam.set(t, l); }
  setSlot(m: Match, day: number, start: number, venueId: string) {
    if (m.venueId) this.byVenue.set(m.venueId, (this.byVenue.get(m.venueId) ?? []).filter((x) => x !== m));
    m.day = day; m.start = start; m.end = start + this.sports.get(m.sportId)!.minutes; m.venueId = venueId; this.indexVenue(m);
  }
  setTeam(m: Match, side: 0 | 1, team: string) { if (side === 0) m.home = team; else m.away = team; this.indexTeam(team, m); }

  gate(m: Match) { return m.round === undefined ? 1 : this.sports.get(m.sportId)!.startDay[5 - m.rounds + m.round] ?? 1; }
  teamOk(team: string, m: Match, day: number, start: number, end: number) {
    const s1 = abs(day, start), e1 = abs(day, end);
    for (const o of this.byTeam.get(team) ?? []) {
      if (o === m || !o.venueId) continue;
      const s2 = abs(o.day, o.start), e2 = abs(o.day, o.end);
      const rest = o.sportId === m.sportId ? CONFIG.minRest : CONFIG.crossRest;
      if (!(s1 >= e2 + rest || e1 + rest <= s2)) return false;
    }
    return true;
  }
  teamsOk(m: Match, day = m.day, start = m.start, end = m.end) {
    return [m.home, m.away].every((t) => !t || this.teamOk(t, m, day, start, end));
  }
  venueFree(venueId: string, m: Match, day: number, start: number, end: number) {
    const b = this.sports.get(m.sportId)!.buffer;
    for (const o of this.byVenue.get(venueId) ?? []) {
      if (o === m || o.day !== day) continue;
      const ob = this.sports.get(o.sportId)!.buffer, bb = Math.max(b, ob);
      if (start < o.end + bb && o.start < end + bb) return false;
    }
    return true;
  }
  private blocked(day: number, start: number, end: number) {
    return CONFIG.blackouts.some((x) => (x.day === undefined || x.day === day) && start < x.end && x.start < end);
  }
  /** Earliest valid (day, start, venue) not before `notBefore` (absolute minutes). Checks teams that are known. */
  findSlot(m: Match, notBefore: number) {
    const sport = this.sports.get(m.sportId)!, pool = sport.venues[m.gender];
    for (let day = Math.max(1, this.gate(m)); day <= CONFIG.maxDay; day++)
      for (let start = CONFIG.dayStart; start + sport.minutes <= CONFIG.dayEnd; start += CONFIG.step) {
        const end = start + sport.minutes;
        if (abs(day, start) < notBefore || this.blocked(day, start, end)) continue;
        if (!this.teamsOk(m, day, start, end)) continue;
        for (const v of pool) if (this.venueFree(v.id, m, day, start, end)) return { day, start, venueId: v.id };
      }
    return null;
  }
  feederEnd(m: Match) {
    let e = 0;
    for (const f of m.feeders) if ("match" in f) { const fm = this.byId.get(f.match)!; if (fm.venueId) e = Math.max(e, abs(fm.day, fm.end)); }
    return e ? e + CONFIG.minRest : 0;
  }
  /** Skeleton: place every match (round by round) in its earliest valid slot. */
  placeAll(sportOrder: string[]) {
    const order = [...this.matches].sort((a, b) => a.round - b.round || sportOrder.indexOf(a.sportId) - sportOrder.indexOf(b.sportId)
      || (a.gender === b.gender ? 0 : a.gender === "male" ? -1 : 1) || a.index - b.index);
    for (const m of order) {
      const s = this.findSlot(m, this.feederEnd(m));
      if (!s) throw new Error(`cannot place ${m.id}`);
      this.setSlot(m, s.day, s.start, s.venueId);
    }
  }
  validate(): Violation[] {
    const v: Violation[] = [];
    for (const m of this.matches) if (m.start < CONFIG.dayStart || m.end > CONFIG.dayEnd || m.day < 1)
      v.push({ rule: "H4", ids: [m.id], message: `${m.id} outside the day window` });
    for (const [vid, list] of this.byVenue) {
      const s = [...list].sort((a, b) => abs(a.day, a.start) - abs(b.day, b.start));
      for (let i = 1; i < s.length; i++) { const p = s[i - 1], c = s[i], b = Math.max(this.sports.get(p.sportId)!.buffer, this.sports.get(c.sportId)!.buffer);
        if (abs(c.day, c.start) < abs(p.day, p.end) + b) v.push({ rule: "H3", ids: [p.id, c.id], message: `venue ${vid} double-booked` }); }
    }
    for (const [team, list] of this.byTeam) {
      const s = list.filter((m) => m.venueId).sort((a, b) => abs(a.day, a.start) - abs(b.day, b.start));
      for (let i = 1; i < s.length; i++) { const gap = abs(s[i].day, s[i].start) - abs(s[i - 1].day, s[i - 1].end);
        if (gap < 0) v.push({ rule: "H1", ids: [s[i - 1].id, s[i].id], message: `${team} in two matches at once` });
        else { const rest = s[i].sportId === s[i - 1].sportId ? CONFIG.minRest : CONFIG.crossRest;
          if (gap < rest) v.push({ rule: "H2", ids: [s[i - 1].id, s[i].id], message: `${team} rests only ${gap} min` }); } }
    }
    for (const m of this.matches) for (const f of m.feeders) if ("match" in f) { const fm = this.byId.get(f.match)!;
      if (abs(m.day, m.start) < abs(fm.day, fm.end) + CONFIG.minRest) v.push({ rule: "F1", ids: [fm.id, m.id], message: `${m.id} starts before ${fm.id} winner has rested` }); }
    return v;
  }
}

export interface Resolution { matchId: string; plannedDay: number; plannedStart: number; day: number; start: number; venueId: string; deltaMinutes: number }

/**
 * Dynamic schedule. Round 1 is concrete from the start. Every later match keeps only a *planned* slot until both
 * teams are known; then it is placed in the earliest slot that is not earlier than the plan and satisfies every rule
 * (venue free, 60-minute rest for both teams, winner-rest after the feeder match, day gate, day window).
 * This function replays a whole tournament with random winners to prove the plan always completes.
 */
export function simulateLive(planner: Schedule, seed: number) {
  const r = rng(seed);
  const s = new Schedule([...planner.sports.values()], planner.matches.map((m) => {
    const c: Match = { ...m, feeders: [...m.feeders] as [Feed, Feed], planned: { day: m.day, start: m.start, venueId: m.venueId } };
    if (m.round > 0) { c.venueId = ""; c.day = 0; c.start = 0; c.end = 0; }
    return c;
  }));
  const queue = new Set(s.matches.filter((m) => m.venueId).map((m) => m.id));
  const resolutions: Resolution[] = []; let unresolved = 0;
  const place = (d: Match) => {
    const p = d.planned!, nb = s.feederEnd(d);
    const f = s.findSlot(d, nb);
    if (!f) { unresolved++; return; }
    s.setSlot(d, f.day, f.start, f.venueId); queue.add(d.id);
    resolutions.push({ matchId: d.id, plannedDay: p.day, plannedStart: p.start, ...f, deltaMinutes: abs(f.day, f.start) - abs(p.day, p.start) });
  };
  while (queue.size) {
    let m: Match | null = null;
    for (const id of queue) { const c = s.byId.get(id)!; if (!m || abs(c.day, c.start) < abs(m.day, m.start) || (abs(c.day, c.start) === abs(m.day, m.start) && c.id < m.id)) m = c; }
    const mm = m!; queue.delete(mm.id);
    mm.winner = r() < 0.5 ? mm.home : mm.away; mm.status = "finished";
    const d = s.dependents.get(mm.id);
    if (d) { s.setTeam(d.m, d.side, mm.winner!); if (d.m.home && d.m.away) place(d.m); }
  }
  const placed = s.matches.filter((m) => m.venueId);
  return { schedule: s, resolutions, unresolved, late: placed.filter((m) => m.day > CONFIG.days).length,
    lastDay: Math.max(...placed.map((m) => m.day)), lastEnd: Math.max(...placed.filter((m) => m.day === Math.max(...placed.map((x) => x.day))).map((m) => m.end)),
    notPlayed: s.matches.filter((m) => m.status !== "finished").length, violations: s.validate() };
}
