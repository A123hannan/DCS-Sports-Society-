import type { Feed, Match, Settings, Sport } from "../types";
import { abs, formatTime12Hour, isBlocked, isTeamOk, isVenueFree } from "./constraints";

const FIRST_ROUND_TARGET_BONUS = 10_000_000;

export interface SlotResult {
  day: number;
  start: number;
  venueId: string;
}

export interface PlacementWindow {
  day: number;
  start: number;
  end: number;
}

export class Schedule {
  matches: Match[] = [];
  byId = new Map<string, Match>();
  byVenue = new Map<string, Match[]>();
  byTeam = new Map<string, Match[]>();
  byClass = new Map<string, Match[]>();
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
      if (t) {
        this.indexTeam(t, m);
        this.indexClass(t.replace(/-[mf]$/, ""), m);
      }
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

  private indexClass(classId: string, m: Match) {
    const list = this.byClass.get(classId) ?? [];
    if (!list.includes(m)) list.push(m);
    this.byClass.set(classId, list);
  }

  reserveExternalMatch(m: Match) {
    if (!m.venueId) return;
    this.indexVenue(m);
    for (const t of [m.home, m.away]) {
      if (t) {
        this.indexTeam(t, m);
        this.indexClass(t.replace(/-[mf]$/, ""), m);
      }
    }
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
    for (const t of [m.home, m.away]) {
      if (t) {
        this.indexTeam(t, m);
        this.indexClass(t.replace(/-[mf]$/, ""), m);
      }
    }
  }

  setTeam(m: Match, side: 0 | 1, team: string) {
    if (side === 0) m.home = team;
    else m.away = team;
    this.indexTeam(team, m);
    this.indexClass(team.replace(/-[mf]$/, ""), m);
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

  classOk(classId: string, m: Match, day: number, start: number, end: number): boolean {
    const matches = this.byClass.get(classId) ?? [];
    return isTeamOk(classId, m, day, start, end, matches, this.config);
  }

  teamsOk(m: Match, day = m.day, start = m.start, end = m.end): boolean {
    for (const t of [m.home, m.away]) {
      if (!t) continue;
      if (!this.teamOk(t, m, day, start, end)) return false;
    }
    return true;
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

  matchesOnDay(classId: string, day: number): number {
    const matches = this.byClass.get(classId);
    if (!matches) return 0;
    let count = 0;
    for (const m of matches) {
      if (m.venueId && m.day === day) count++;
    }
    return count;
  }

  private matchesOnCalendarDay(day: number): number {
    return this.matches.reduce(
      (count, match) => count + Number(Boolean(match.venueId) && match.day === day),
      0
    );
  }

  private matchesOnDayForSport(sportId: string, gender: Match["gender"], day: number): number {
    let count = 0;
    for (const m of this.matches) {
      if (m.venueId && m.sportId === sportId && m.gender === gender && m.day === day) {
        count++;
      }
    }
    return count;
  }

  private firstRoundMatchesOnDayForSport(
    sportId: string,
    gender: Match["gender"],
    day: number
  ): number {
    return this.matches.reduce(
      (count, match) =>
        count +
        Number(
          Boolean(match.venueId) &&
            match.sportId === sportId &&
          match.gender === gender &&
          match.round === 0 &&
            match.round < match.rounds - 1 &&
            match.day === day
        ),
      0
    );
  }

  /**
   * Returns the maximum absolute-minute value of all placed matches in the given round,
   * across all sports. Returns 0 if no matches in that round are placed yet.
   */
  maxAbsEndOfRound(round: number): number {
    let maxEnd = 0;
    for (const m of this.matches) {
      if (m.venueId && m.round === round) {
        maxEnd = Math.max(maxEnd, abs(m.day, m.end));
      }
    }
    return maxEnd;
  }

  /**
   * Returns the latest day on which any match from the given round is scheduled.
   */
  maxDayOfRound(round: number): number {
    let maxDay = 0;
    for (const m of this.matches) {
      if (m.venueId && m.round === round) {
        maxDay = Math.max(maxDay, m.day);
      }
    }
    return maxDay;
  }

  /**
   * Earliest valid slot not before `notBefore` (absolute minutes),
   * within days [minDay, maxDay], respecting per-sport operating windows
   * and balancing class/sport daily participation.
   */
  findSlot(
    m: Match,
    notBefore: number,
    latestDay?: number,
    minDay?: number,
    firstRoundDailyTarget?: number
  ): SlotResult | null {
    const sport = this.sports.get(m.sportId);
    if (!sport) return null;
    const pool = sport.venues[m.gender] || [];
    const isFinal = m.round === m.rounds - 1;
    const maxDay = latestDay ?? (this.config.maxDay ?? this.config.days);
    const finalDay = this.config.days;
    // Use caller-supplied minDay (from round boundary), falling back to gate logic
    const gateDay = isFinal ? finalDay : Math.max(1, this.gate(m));
    const effectiveMinDay = Math.max(gateDay, minDay ?? 1);
    const step = this.config.step ?? 5;

    const windows: PlacementWindow[] = this.config.dayWindows?.length
      ? this.config.dayWindows
      : Array.from({ length: maxDay }, (_, index) => ({
        day: index + 1,
        start: this.config.dayStart,
        end: this.config.dayEnd,
      }));

    const minSportStart = this.config.sportMinStartTime?.[m.sportId] ?? 0;
    const sportWindows =
      sport.genderDayWindows?.[m.gender] ??
      sport.dayWindows ??
      this.config.sportDayWindows?.[m.sportId];

    const cHome = m.home ? m.home.replace(/-[mf]$/, "") : null;
    const cAway = m.away ? m.away.replace(/-[mf]$/, "") : null;

    let bestSlot: SlotResult | null = null;
    let bestScore = Infinity;

    for (const window of windows) {
      const { day } = window;
      if (day < effectiveMinDay || day > maxDay) continue;

      const sportWindow = sportWindows?.find((w) => w.day === day);
      const windowStart = Math.max(
        window.start,
        sportWindow?.start ?? window.start,
        minSportStart
      );
      const windowEnd = Math.min(
        window.end,
        sportWindow?.end ?? window.end
      );

      for (
        let start = windowStart;
        start + sport.minutes <= windowEnd;
        start += step
      ) {
        const end = start + sport.minutes;
        if (
          abs(day, start) < notBefore ||
          isBlocked(day, start, end, this.config.blackouts)
        ) {
          continue;
        }
        if (!this.teamsOk(m, day, start, end)) continue;

        let selectedVenue: string | null = null;
        for (const venue of pool) {
          if (this.venueFree(venue.id, m, day, start, end)) {
            selectedVenue = venue.id;
            break;
          }
        }

        if (selectedVenue) {
          const dayLoad = this.matchesOnCalendarDay(day);
          const sportLoad = this.matchesOnDayForSport(m.sportId, m.gender, day);
          const homeCount = cHome ? this.matchesOnDay(cHome, day) : 0;
          const awayCount = cAway ? this.matchesOnDay(cAway, day) : 0;
          const knownClassesCount = Number(Boolean(cHome)) + Number(Boolean(cAway));
          const classPenalty = knownClassesCount === 0
            ? 0
            : homeCount + awayCount;
          const score =
            dayLoad * 10000 +
            sportLoad * 1000 +
            classPenalty * 100 +
            day * 10 +
            (m.round === 1 &&
            m.round < m.rounds - 1 &&
            m.feeders.some((feeder) => "team" in feeder) &&
            day <= 3
              ? -10_000_000
              : 0) +
            start / 100 -
            (m.round === 0 &&
            m.round < m.rounds - 1 &&
            firstRoundDailyTarget !== undefined &&
            this.firstRoundMatchesOnDayForSport(m.sportId, m.gender, day) <
              firstRoundDailyTarget
              ? FIRST_ROUND_TARGET_BONUS
              : 0);

          if (score < bestScore) {
            bestScore = score;
            bestSlot = { day, start, venueId: selectedVenue };
          }
        }
      }
    }

    return bestSlot;
  }

  findEarliestSlot(
    match: Match,
    notBefore: number,
    latestDay = this.config.maxDay ?? this.config.days,
    minDay = 1
  ): SlotResult | null {
    for (let day = minDay; day <= latestDay; day++) {
      const slot = this.findSlot(match, notBefore, day, day);
      if (slot) return slot;
    }
    return null;
  }

  /**
   * Places matches round by round. Feeder rest is enforced per match, while
   * round deadlines keep early matches from consuming the days needed by later
   * rounds.
   */
  placeAll(
    sportOrder: string[],
    latestDayByMatch: Map<string, number> = new Map(),
    firstRoundTargets: Map<string, number> = new Map()
  ): void {
    const roundGroups = new Map<number, Match[]>();
    for (const match of this.matches) {
      const group = roundGroups.get(match.round) ?? [];
      group.push(match);
      roundGroups.set(match.round, group);
    }

    for (const round of [...roundGroups.keys()].sort((a, b) => a - b)) {
      const matches = [...roundGroups.get(round)!].sort(
        (a, b) =>
          Number(b.round === 1 && b.feeders.some((feeder) => "team" in feeder)) -
            Number(a.round === 1 && a.feeders.some((feeder) => "team" in feeder)) ||
          sportOrder.indexOf(a.sportId) - sportOrder.indexOf(b.sportId) ||
          (a.gender === b.gender
            ? 0
            : a.sportId === b.sportId &&
              (a.sportId === "badminton" || a.sportId === "tabletennis")
              ? a.gender === "female" ? -1 : 1
              : a.gender === "male" ? -1 : 1) ||
          a.index - b.index
      );

      for (const match of matches) {
        const latestDay = latestDayByMatch.get(match.id);
        const slot = this.findSlot(
          match,
          this.feederEnd(match),
          latestDay,
          undefined,
          firstRoundTargets.get(`${match.sportId}:${match.gender}`)
        );
        if (!slot) {
          const sport = this.sports.get(match.sportId);
          const minRest = this.config.minRest ?? 60;
          const feederDetails = match.feeders
            .filter((feed): feed is Extract<Feed, { match: string }> => "match" in feed)
            .map((feed) => {
              const feeder = this.byId.get(feed.match);
              return feeder
                ? `${feeder.id} on Day ${feeder.day} ending ${formatTime12Hour(feeder.end)}`
                : feed.match;
            })
            .join(", ");
          const readyAt = this.feederEnd(match);
          const readyDay = readyAt ? Math.floor(readyAt / 1440) + 1 : 0;
          const readyTime = readyAt ? formatTime12Hour(readyAt % 1440) : "";
          const genderWindow =
            sport?.genderDayWindows?.[match.gender]?.find((w) => w.end > w.start) ??
            sport?.genderDayWindows?.[match.gender]?.[0];
          const genderWindowDetails = genderWindow
            ? `configured ${match.gender} block ${formatTime12Hour(genderWindow.start)}-${formatTime12Hour(genderWindow.end)}; `
            : "";
          throw new Error(
            `cannot place ${sport?.name ?? "sport"} match ${match.id} (round ${round}, ` +
            `${sport?.minutes ?? "unknown"}-minute match, allowed through Day ` +
            `${latestDay ?? this.config.maxDay ?? this.config.days}; ` +
            `${readyAt ? `winner available after ${minRest} minutes on Day ${readyDay} at ${readyTime}; ` : ""}` +
            `${genderWindowDetails}check daily hours and venue availability; feeders: ${feederDetails || "none"})`
          );
        }
        this.setSlot(match, slot.day, slot.start, slot.venueId);
      }
    }
  }
}
