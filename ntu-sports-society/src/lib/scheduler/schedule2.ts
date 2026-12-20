import type {
  Blackout,
  DayTiming,
  Feed,
  Gender,
  Match,
  Tournament,
  TournamentSport,
  Venue,
} from "../types";
import { buildCricketMaleExhibitionMatch } from "./exhibition";

export type Schedule2Format =
  | "double_round_robin_top4"
  | "round_robin_top4"
  | "round_robin_top2"
  | "qual_4_top8"
  | "qual_3_top8"
  | "qual_2_top8"
  | "qual_2_top4"
  | "qual_1_top8"
  | "qual_1_top4"
  | "qual_2_top2"
  | "double_elimination"
  | "best_of_5"
  | "best_of_3"
  | "single_elimination";

export interface Schedule2Violation {
  rule:
  | "TEAM_OVERLAP"
  | "TEAM_REST"
  | "CLASS_REST"
  | "VENUE_OVERLAP"
  | "DAY_WINDOW"
  | "SPORT_WINDOW"
  | "DURATION"
  | "BLACKOUT"
  | "FEEDER_ORDER"
  | "ROUND_ORDER"
  | "FINALS_DAY";
  ids: string[];
  message: string;
}

export interface Schedule2DivisionSummary {
  sportId: string;
  sportName: string;
  gender: Gender;
  teamCount: number;
  format: Schedule2Format;
  matchCount: number;
  preliminaryCapacity: number;
}

export interface Schedule2Summary {
  days: number;
  preliminaryDays: number;
  totalMatches: number;
  targetRestMinutes: number;
  minAchievedRestMinutes: number | null;
  openingCoverageRatio: number;
  openingClassesInEarlyWindow: number;
  totalOpeningClassSlots: number;
  divisions: Schedule2DivisionSummary[];
}

export interface Schedule2GenerationResult {
  success: boolean;
  matches: Match[];
  summary?: Schedule2Summary;
  error?: string;
  violations?: Schedule2Violation[];
}

interface TimeInterval {
  start: number;
  end: number;
}

interface DivisionConfig {
  key: string;
  sport: TournamentSport;
  gender: Gender;
  teamIds: string[];
  venues: Venue[];
  duration: number;
  buffer: number;
  dayIntervals: Map<number, TimeInterval[]>;
  dayCapacity: Map<number, number>;
  prelimCapacity: number;
  maxRoundsPerDay: Map<number, number>;
  maxAdaptiveRoundsPerDay: Map<number, number>;
  totalSeqRoundCapacity: number;
  totalAdaptiveSeqRoundCapacity: number;
  preliminaryGroups: Partial<Record<Gender, string[][]>>;
}

interface ParsedSchedule2Input {
  days: number;
  prelimEndDay: number;
  dayWindows: Map<number, TimeInterval>;
  blackouts: Blackout[];
  divisions: DivisionConfig[];
  errors: string[];
}

interface FormatSpec {
  format: Schedule2Format;
  totalMatches: number;
  prelimMatches: number;
  totalRounds: number; // including final round
}

interface DrawBuildResult {
  matches: Match[];
  format: Schedule2Format;
  openingMatchIds: Set<string>;
}

const DEFAULT_TARGET_REST = 45;
const ADAPTIVE_REST_TIERS = [45, 40, 35, 30];
const TIME_STEP = 5;

function createRng(seed: number): () => number {
  let state = seed | 0;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffleList<T>(items: readonly T[], rand: () => number): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function absMin(day: number, minutes: number): number {
  return (day - 1) * 1440 + minutes;
}

function formatClock(minutes: number): string {
  const norm = ((minutes % 1440) + 1440) % 1440;
  const h24 = Math.floor(norm / 60);
  const h12 = h24 % 12 || 12;
  const m = String(norm % 60).padStart(2, "0");
  return `${h12}:${m} ${h24 < 12 ? "AM" : "PM"}`;
}

function parseBlackoutNumber(value: number | string): number {
  return typeof value === "number" ? value : Number(value);
}

function subtractBlackouts(
  base: TimeInterval,
  day: number,
  blackouts: Blackout[]
): TimeInterval[] {
  let intervals: TimeInterval[] = [{ ...base }];
  for (const b of blackouts) {
    if (b.day !== undefined && b.day !== day) continue;
    const bs = parseBlackoutNumber(b.start);
    const be = parseBlackoutNumber(b.end);
    if (!Number.isFinite(bs) || !Number.isFinite(be) || bs >= be) continue;

    const next: TimeInterval[] = [];
    for (const iv of intervals) {
      if (be <= iv.start || bs >= iv.end) {
        next.push(iv);
      } else {
        if (bs > iv.start) next.push({ start: iv.start, end: bs });
        if (be < iv.end) next.push({ start: be, end: iv.end });
      }
    }
    intervals = next;
  }
  return intervals.filter((iv) => iv.end > iv.start);
}

function countIntervalSlots(
  intervals: TimeInterval[],
  duration: number,
  buffer: number
): number {
  let total = 0;
  for (const iv of intervals) {
    const len = iv.end - iv.start;
    if (len >= duration) {
      total += 1 + Math.floor((len - duration) / Math.max(1, duration + buffer));
    }
  }
  return total;
}

function estimateRoundsInDay(
  intervals: TimeInterval[],
  duration: number,
  rest: number
): number {
  if (intervals.length === 0) return 0;
  const earliest = intervals[0].start;
  const latest = intervals[intervals.length - 1].end;
  const span = latest - earliest;
  if (span < duration) return 0;
  return 1 + Math.floor((span - duration) / Math.max(1, duration + rest));
}

function intersectDayTiming(
  base: TimeInterval,
  timing: DayTiming | undefined
): TimeInterval | null {
  if (!timing) return base;
  const start = Math.max(base.start, timing.startMinutes);
  const end = Math.min(base.end, timing.endMinutes);
  return start < end ? { start, end } : null;
}

export function parseSchedule2Input(tournament: Tournament): ParsedSchedule2Input {
  const errors: string[] = [];
  const days = tournament.days;
  if (!Number.isInteger(days) || days < 2) {
    errors.push("Configure at least 2 tournament days.");
  }

  const timings = [...(tournament.dayTimings ?? [])].sort((a, b) => a.day - b.day);
  if (timings.length !== days) {
    errors.push(`Configure one start and end time for each of the ${days} tournament days.`);
  }

  const dayWindows = new Map<number, TimeInterval>();
  timings.forEach((timing, idx) => {
    if (timing.day !== idx + 1) {
      errors.push(
        `Tournament day numbers must be consecutive starting at Day 1 (found Day ${timing.day}).`
      );
    }
    if (
      !Number.isInteger(timing.startMinutes) ||
      !Number.isInteger(timing.endMinutes) ||
      timing.startMinutes < 0 ||
      timing.endMinutes > 1440 ||
      timing.startMinutes >= timing.endMinutes
    ) {
      errors.push(`Day ${timing.day} must have a valid start and end time within the same day.`);
    } else {
      dayWindows.set(timing.day, { start: timing.startMinutes, end: timing.endMinutes });
    }
  });

  const classes = tournament.classes ?? [];
  if (classes.length < 2) {
    errors.push("Select at least two participating classes in the class pool.");
  }
  if (new Set(classes).size !== classes.length) {
    errors.push("Participating classes must not contain duplicates.");
  }
  const classPoolSet = new Set(classes);

  if (!tournament.sports || tournament.sports.length === 0) {
    errors.push("Enable at least one sport.");
  }
  if (
    new Set((tournament.sports ?? []).map((s) => s.sportId)).size !==
    (tournament.sports ?? []).length
  ) {
    errors.push("Each sport can only be configured once.");
  }

  const blackouts = tournament.blackouts ?? [];
  const prelimEndDay = days <= 5 ? days : Math.max(1, days - 1);
  const divisions: DivisionConfig[] = [];

  for (const sport of tournament.sports ?? []) {
    if (!Number.isInteger(sport.matchDurationMinutes) || sport.matchDurationMinutes < 1) {
      errors.push(`${sport.name} must have a match duration greater than zero.`);
      continue;
    }
    if (!Number.isInteger(sport.bufferMinutes) || sport.bufferMinutes < 0) {
      errors.push(`${sport.name} must have a non-negative changeover time.`);
      continue;
    }

    for (const gender of ["female", "male"] as const) {
      const enabled = gender === "male" ? sport.maleEnabled : sport.femaleEnabled;
      if (!enabled) continue;

      const venues = sport.venues?.[gender] ?? [];
      if (venues.length === 0) {
        errors.push(`${sport.name} is enabled for ${gender} teams but has no venue configured.`);
        continue;
      }

      const rawSelected = sport.classIds?.[gender];
      if (rawSelected && new Set(rawSelected).size !== rawSelected.length) {
        errors.push(`${sport.name} ${gender} class selection contains duplicates.`);
        continue;
      }
      if (rawSelected?.some((cid) => !classPoolSet.has(cid))) {
        errors.push(`${sport.name} ${gender} classes must belong to the tournament class pool.`);
        continue;
      }
      const selectedClassIds = rawSelected ?? classes;
      if (selectedClassIds.length < 2) {
        errors.push(`${sport.name} needs at least two selected ${gender} classes.`);
        continue;
      }

      const teamIds = selectedClassIds.map(
        (cid) => `${cid}-${gender === "male" ? "m" : "f"}`
      );
      if (sport.usePreliminaryGroups) {
        const groups = sport.preliminaryGroups?.[gender] ?? [];
        const normalizedGroupTeams = groups
          .flat()
          .filter((classId) => selectedClassIds.includes(classId))
          .map((classId) => `${classId}-${gender === "male" ? "m" : "f"}`);
        if (groups.length > 0) {
          if (
            new Set(normalizedGroupTeams).size !== normalizedGroupTeams.length ||
            normalizedGroupTeams.length !== teamIds.length ||
            !teamIds.every((teamId) => normalizedGroupTeams.includes(teamId))
          ) {
            errors.push(
              `${sport.name} (${gender}) fixed preliminary groups must include every selected class exactly once.`
            );
          }
          if (groups.some((group) => group.length < 2)) {
            errors.push(
              `${sport.name} (${gender}) every preliminary group must contain at least two teams.`
            );
          }
        }
      }
      // Badminton gets compact slots for the seven-day gala so both gender
      // divisions can complete their rounds on the two shared courts.
      const isSevenDayBadminton = sport.sportId === "badminton" && days === 7;
      const isWomensBadminton = sport.sportId === "badminton" && gender === "female";
      const divisionDuration =
        isSevenDayBadminton || isWomensBadminton
          ? Math.min(sport.matchDurationMinutes, 15)
          : sport.matchDurationMinutes;
      const divisionBuffer =
        isSevenDayBadminton || isWomensBadminton ? 0 : sport.bufferMinutes;
      const dayIntervals = new Map<number, TimeInterval[]>();
      const dayCapacity = new Map<number, number>();
      const maxRoundsPerDay = new Map<number, number>();
      const maxAdaptiveRoundsPerDay = new Map<number, number>();
      let prelimCapacity = 0;
      let totalSeqRoundCapacity = 0;
      let totalAdaptiveSeqRoundCapacity = 0;

      for (let day = 1; day <= days; day++) {
        const baseWin = dayWindows.get(day);
        if (!baseWin) continue;

        const sportTiming = sport.dayTimings?.find((dt) => dt.day === day);
        if (
          sportTiming &&
          (!Number.isInteger(sportTiming.startMinutes) ||
            !Number.isInteger(sportTiming.endMinutes) ||
            sportTiming.startMinutes < 0 ||
            sportTiming.endMinutes > 1440 ||
            sportTiming.startMinutes >= sportTiming.endMinutes)
        ) {
          errors.push(`${sport.name} must have valid hours on Day ${day}.`);
          continue;
        }
        const isSplitDaysMode =
          sport.genderScheduleMode === "split_days" &&
          sport.maleEnabled &&
          sport.femaleEnabled;
        const assignedDays = sport.genderDayAssignments?.[gender];
        if (
          isSplitDaysMode &&
          day < days &&
          assignedDays &&
          !assignedDays.includes(day)
        ) {
          dayIntervals.set(day, []);
          dayCapacity.set(day, 0);
          maxRoundsPerDay.set(day, 0);
          maxAdaptiveRoundsPerDay.set(day, 0);
          continue;
        }

        const genderTiming = isSplitDaysMode
          ? undefined
          : sport.genderDayTimings?.[gender]?.find((dt) => dt.day === day);
        if (
          genderTiming &&
          (!Number.isInteger(genderTiming.startMinutes) ||
            !Number.isInteger(genderTiming.endMinutes) ||
            genderTiming.startMinutes < 0 ||
            genderTiming.endMinutes > 1440 ||
            genderTiming.startMinutes >= genderTiming.endMinutes)
        ) {
          errors.push(`${sport.name} must have valid ${gender} hours on Day ${day}.`);
          continue;
        }

        let eff = intersectDayTiming(baseWin, sportTiming);
        if (eff && genderTiming) {
          eff = intersectDayTiming(eff, genderTiming);
        }
        const free = eff ? subtractBlackouts(eff, day, blackouts) : [];
        const slots =
          countIntervalSlots(free, divisionDuration, divisionBuffer) *
          venues.length;
        const seqRounds = estimateRoundsInDay(
          free,
          divisionDuration,
          DEFAULT_TARGET_REST
        );
        const adaptiveSeqRounds = estimateRoundsInDay(
          free,
          divisionDuration,
          ADAPTIVE_REST_TIERS[ADAPTIVE_REST_TIERS.length - 1]
        );

        dayIntervals.set(day, free);
        dayCapacity.set(day, slots);
        maxRoundsPerDay.set(day, seqRounds);
        maxAdaptiveRoundsPerDay.set(day, adaptiveSeqRounds);

        if (day <= prelimEndDay || days <= 5) {
          prelimCapacity += slots;
          totalSeqRoundCapacity += seqRounds;
          totalAdaptiveSeqRoundCapacity += adaptiveSeqRounds;
        }
      }

      const isSplitDaysSport =
        sport.genderScheduleMode === "split_days" &&
        sport.maleEnabled &&
        sport.femaleEnabled;
      if (isSplitDaysSport && prelimCapacity === 0) {
        errors.push(
          `${sport.name} (${gender}) has no dedicated preliminary days assigned before Finals Day (Day ${days}).`
        );
      }

      const finalCap = dayCapacity.get(days) ?? 0;
      if (finalCap < 1) {
        errors.push(
          `${sport.name} (${gender}) has no playable time window on Finals Day (Day ${days}).`
        );
      }

      divisions.push({
        key: `${sport.sportId}:${gender}`,
        sport,
        gender,
        teamIds,
        venues,
        duration: divisionDuration,
        buffer: divisionBuffer,
        dayIntervals,
        dayCapacity,
        prelimCapacity,
        maxRoundsPerDay,
        maxAdaptiveRoundsPerDay,
        totalSeqRoundCapacity,
        totalAdaptiveSeqRoundCapacity,
        preliminaryGroups:
          sport.usePreliminaryGroups
            ? Object.fromEntries(
              (["male", "female"] as const).map((groupGender) => [
                groupGender,
                (sport.preliminaryGroups?.[groupGender] ?? []).map((group) =>
                  group.map(
                    (classId) =>
                      `${classId}-${groupGender === "male" ? "m" : "f"}`
                  )
                ),
              ])
            )
            : {},
      });
    }
  }

  if (divisions.length === 0 && errors.length === 0) {
    errors.push("Enable at least one sport and gender division with participating teams.");
  }

  // Adjust capacity when multiple enabled divisions share the same physical venue(s) in overlapping windows
  if (divisions.length > 1) {
    const mergeIntervals = (list: TimeInterval[]): TimeInterval[] => {
      if (list.length === 0) return [];
      const sorted = [...list].sort((a, b) => a.start - b.start);
      const merged: TimeInterval[] = [{ ...sorted[0] }];
      for (let i = 1; i < sorted.length; i++) {
        const prev = merged[merged.length - 1];
        if (sorted[i].start <= prev.end) {
          prev.end = Math.max(prev.end, sorted[i].end);
        } else {
          merged.push({ ...sorted[i] });
        }
      }
      return merged;
    };

    for (let day = 1; day <= (days <= 5 ? days : prelimEndDay); day++) {
      const venueUsers = new Map<string, DivisionConfig[]>();
      for (const div of divisions) {
        if ((div.dayCapacity.get(day) ?? 0) <= 0) continue;
        for (const v of div.venues) {
          const list = venueUsers.get(v.id) ?? [];
          list.push(div);
          venueUsers.set(v.id, list);
        }
      }

      const venueDeductions = new Map<string, number>();
      for (const [venueId, users] of venueUsers) {
        if (users.length < 2) continue;
        const allIvs = users.flatMap((u) => u.dayIntervals.get(day) ?? []);
        const minDur = Math.min(...users.map((u) => u.duration));
        const maxBuf = Math.max(...users.map((u) => u.buffer));
        const unionSlots = countIntervalSlots(mergeIntervals(allIvs), minDur, maxBuf);

        const ownPerUser = users.map((u) =>
          countIntervalSlots(u.dayIntervals.get(day) ?? [], u.duration, u.buffer)
        );
        const sumOwn = ownPerUser.reduce((s, c) => s + c, 0);
        if (sumOwn <= unionSlots) continue;

        const excess = sumOwn - unionSlots;
        const totalTeams = users.reduce((s, u) => s + u.teamIds.length, 0) || 1;
        const exactShares = users.map((u) => (unionSlots * u.teamIds.length) / totalTeams);
        const shares = exactShares.map((val) => Math.floor(val));
        let remSlots = unionSlots - shares.reduce((s, c) => s + c, 0);
        const byRemainder = users
          .map((_, idx) => ({ idx, frac: exactShares[idx] - shares[idx] }))
          .sort((a, b) => b.frac - a.frac);
        for (const item of byRemainder) {
          if (remSlots <= 0) break;
          if (shares[item.idx] < ownPerUser[item.idx]) {
            shares[item.idx]++;
            remSlots--;
          }
        }
        users.forEach((u, idx) => {
          const shareOfUnion = shares[idx];
          const loss = Math.max(0, Math.min(ownPerUser[idx] - shareOfUnion, excess));
          const key = `${u.key}:${venueId}`;
          venueDeductions.set(key, loss);
        });
      }

      if (venueDeductions.size > 0) {
        for (const div of divisions) {
          let totalLoss = 0;
          for (const v of div.venues) {
            totalLoss += venueDeductions.get(`${div.key}:${v.id}`) ?? 0;
          }
          if (totalLoss > 0) {
            const oldCap = div.dayCapacity.get(day) ?? 0;
            const nextCap = Math.max(0, oldCap - totalLoss);
            div.dayCapacity.set(day, nextCap);
          }
        }
      }
    }

    for (const div of divisions) {
      let sumPrelim = 0;
      for (let day = 1; day <= (days <= 5 ? days : prelimEndDay); day++) {
        sumPrelim += div.dayCapacity.get(day) ?? 0;
      }
      div.prelimCapacity = sumPrelim;
    }
  }

  return {
    days,
    prelimEndDay,
    dayWindows,
    blackouts,
    divisions,
    errors,
  };
}

function getEliminationRoundName(round: number, rounds: number, prefix = ""): string {
  const fromEnd = rounds - 1 - round;
  let base: string;
  if (fromEnd === 0) base = "Final";
  else if (fromEnd === 1) base = "Semi-final";
  else if (fromEnd === 2) base = "Quarter-final";
  else base = `Round ${round + 1}`;
  return prefix ? `${prefix} ${base}` : base;
}

function createMatchShell(params: {
  id: string;
  sportId: string;
  gender: Gender;
  round: number;
  rounds: number;
  roundName: string;
  index: number;
  feeders: [Feed, Feed];
  groupId?: string;
}): Match {
  const [f0, f1] = params.feeders;
  return {
    id: params.id,
    sportId: params.sportId,
    gender: params.gender,
    round: params.round,
    rounds: params.rounds,
    roundName: params.roundName,
    index: params.index,
    feeders: [f0, f1],
    groupId: params.groupId,
    home: "team" in f0 ? f0.team : null,
    away: "team" in f1 ? f1.team : null,
    venueId: "",
    day: 0,
    start: 0,
    end: 0,
    status: "scheduled",
    winner: null,
    provisional: !("team" in f0 && "team" in f1),
  };
}

function findOpeningMatchIds(matches: Match[]): Set<string> {
  const sorted = [...matches].sort((a, b) => a.round - b.round || a.index - b.index);
  const seen = new Set<string>();
  const opening = new Set<string>();
  for (const m of sorted) {
    let isFirst = false;
    for (const f of m.feeders) {
      if ("team" in f && !seen.has(f.team)) {
        seen.add(f.team);
        isFirst = true;
      }
    }
    if (isFirst) opening.add(m.id);
  }
  return opening;
}

/**
 * Generates disjoint rounds of pairings where every team plays exactly `matchesPerTeam`
 * distinct opponents, partitioned cleanly into rounds so no team appears twice in one round.
 */
function buildQualificationRounds(
  teams: string[],
  matchesPerTeam: number
): Array<Array<[string, string]>> {
  const n = teams.length;
  if (matchesPerTeam >= n) {
    // Full single or double round-robin via circle method
    const list: Array<string | null> = [...teams];
    if (list.length % 2 === 1) list.push(null);
    const total = list.length;
    const singleRounds: Array<Array<[string, string]>> = [];
    for (let r = 0; r < total - 1; r++) {
      const pairs: Array<[string, string]> = [];
      for (let i = 0; i < total / 2; i++) {
        const a = list[i];
        const b = list[total - 1 - i];
        if (a && b) pairs.push(r % 2 === 0 ? [a, b] : [b, a]);
      }
      singleRounds.push(pairs);
      const fixed = list[0];
      const last = list.pop()!;
      list.splice(1, 0, last);
      list[0] = fixed;
    }
    if (matchesPerTeam <= n - 1) {
      return singleRounds.slice(0, matchesPerTeam);
    }
    // Double round-robin
    const secondLeg = singleRounds.map((pairs) =>
      pairs.map(([a, b]): [string, string] => [b, a])
    );
    return [...singleRounds, ...secondLeg];
  }

  if (n % 2 === 0) {
    // Even N: take first `matchesPerTeam` rounds from circle method (exact 1 match/team/round)
    const list = [...teams];
    const rounds: Array<Array<[string, string]>> = [];
    for (let r = 0; r < matchesPerTeam; r++) {
      const pairs: Array<[string, string]> = [];
      for (let i = 0; i < n / 2; i++) {
        const a = list[i];
        const b = list[n - 1 - i];
        pairs.push(r % 2 === 0 ? [a, b] : [b, a]);
      }
      rounds.push(pairs);
      const fixed = list[0];
      const last = list.pop()!;
      list.splice(1, 0, last);
      list[0] = fixed;
    }
    return rounds;
  }

  if (n % 2 === 1) {
    // Odd N: run `matchesPerTeam` full circle-method rounds on (N+1) slots so every round has (N-1)/2 pairs
    // (every class except 1 rotating bye plays in every round), plus a minimal catch-up round for the bye teams.
    const slots: Array<string | null> = [...teams, null];
    const total = slots.length; // even
    const rounds: Array<Array<[string, string]>> = [];
    const byeTeams: string[] = [];
    const played = new Map<string, Set<string>>(teams.map((t) => [t, new Set()]));
    const balancedMatchesPerTeam =
      matchesPerTeam % 2 === 1 ? matchesPerTeam + 1 : matchesPerTeam;

    for (let r = 0; r < balancedMatchesPerTeam; r++) {
      const pairs: Array<[string, string]> = [];
      for (let i = 0; i < total / 2; i++) {
        const a = slots[i];
        const b = slots[total - 1 - i];
        if (a && b) {
          pairs.push(r % 2 === 0 ? [a, b] : [b, a]);
          played.get(a)!.add(b);
          played.get(b)!.add(a);
        } else if (a || b) {
          byeTeams.push((a ?? b)!);
        }
      }
      rounds.push(pairs);
      const fixed = slots[0];
      const last = slots.pop()!;
      slots.splice(1, 0, last);
      slots[0] = fixed;
    }

    const catchUp: Array<[string, string]> = [];
    const usedInCatchUp = new Set<string>();
    const needCatchUp = [...byeTeams];
    while (needCatchUp.length >= 2) {
      const a = needCatchUp.shift()!;
      if (usedInCatchUp.has(a)) continue;
      let bIdx = needCatchUp.findIndex(
        (cand) => !usedInCatchUp.has(cand) && !played.get(a)!.has(cand)
      );
      if (bIdx === -1) {
        bIdx = needCatchUp.findIndex((cand) => !usedInCatchUp.has(cand) && cand !== a);
      }
      if (bIdx >= 0) {
        const b = needCatchUp.splice(bIdx, 1)[0];
        catchUp.push([a, b]);
        played.get(a)!.add(b);
        played.get(b)!.add(a);
        usedInCatchUp.add(a);
        usedInCatchUp.add(b);
      }
    }
    for (const u of needCatchUp) {
      if (usedInCatchUp.has(u)) continue;
      const partner =
        teams.find((v) => v !== u && !usedInCatchUp.has(v) && !played.get(u)!.has(v)) ??
        teams.find((v) => v !== u && !usedInCatchUp.has(v));
      if (partner) {
        catchUp.push([u, partner]);
        played.get(u)!.add(partner);
        played.get(partner)!.add(u);
        usedInCatchUp.add(u);
        usedInCatchUp.add(partner);
      }
    }
    if (catchUp.length > 0) rounds.push(catchUp);
    return rounds;
  }
  return [];
}

function buildGroupedQualificationRounds(
  teams: string[],
  groups: string[][],
  matchesPerTeam: number
): Array<Array<[string, string]>> {
  const normalizedGroups = groups
    .map((group) => group.filter((teamId) => teams.includes(teamId)))
    .filter((group) => group.length >= 2);
  if (normalizedGroups.length === 0) {
    return buildQualificationRounds(teams, matchesPerTeam);
  }

  const covered = new Set(normalizedGroups.flat());
  const extraTeams = teams.filter((teamId) => !covered.has(teamId));
  if (extraTeams.length > 0) {
    const target = normalizedGroups.find(
      (group) => group.length < Math.ceil(teams.length / normalizedGroups.length)
    );
    if (target) target.push(...extraTeams);
    else normalizedGroups.push(extraTeams);
  }

  const roundsByGroup = normalizedGroups.map((group) =>
    buildQualificationRounds(group, matchesPerTeam)
  );
  const allGroupsOdd = normalizedGroups.length >= 4 &&
    normalizedGroups.every((group) => group.length % 2 === 1);

  // If every configured group is odd, one team in each group would otherwise
  // sit out every qualification wave. Pair those byes across groups so every
  // class gets a fixture in each wave. These cross-group fixtures are assigned
  // to the overall qualification pool (not either group's standings).
  if (allGroupsOdd) {
    return Array.from({ length: matchesPerTeam }, (_, roundIndex) => {
      const round = roundsByGroup.flatMap((groupRounds) => groupRounds[roundIndex] ?? []);
      const byes = normalizedGroups.map((group, groupIndex) => {
        const played = new Set(
          (roundsByGroup[groupIndex][roundIndex] ?? []).flatMap(([a, b]) => [a, b])
        );
        return group.find((teamId) => !played.has(teamId));
      }).filter((teamId): teamId is string => Boolean(teamId));

      for (let index = 0; index + 1 < byes.length; index += 2) {
        round.push([byes[index], byes[index + 1]]);
      }
      return round;
    }).filter((round) => round.length > 0);
  }

  // For mixed even/odd groups, preserve independent group standings and the
  // existing local bye/catch-up behavior.
  const roundCount = Math.max(0, ...roundsByGroup.map((rounds) => rounds.length));
  return Array.from({ length: roundCount }, (_, roundIndex) =>
    roundsByGroup.flatMap((rounds) => rounds[roundIndex] ?? [])
  ).filter((round) => round.length > 0);
}

function getFormatSpec(
  n: number,
  format: Schedule2Format,
  groupSizes: number[] = []
): FormatSpec {
  if (format === "best_of_5") {
    return { format, totalMatches: 5, prelimMatches: 4, totalRounds: 5 };
  }
  if (format === "best_of_3") {
    return { format, totalMatches: 3, prelimMatches: 2, totalRounds: 3 };
  }
  if (format === "single_elimination") {
    const rounds = Math.max(1, Math.ceil(Math.log2(n)));
    return { format, totalMatches: n - 1, prelimMatches: Math.max(0, n - 2), totalRounds: rounds };
  }
  if (format === "double_elimination") {
    const wbRounds = Math.ceil(Math.log2(n));
    const totalRounds = n === 3 ? 3 : 2 * wbRounds;
    return { format, totalMatches: 2 * n - 2, prelimMatches: 2 * n - 3, totalRounds };
  }

  if (format === "double_round_robin_top4") {
    const qualMatches = n * (n - 1);
    const qualRounds = (n % 2 === 0 ? n - 1 : n) * 2;
    const playoffMatches = n >= 4 ? 3 : 1;
    const playoffRounds = n >= 4 ? 2 : 1;
    return {
      format,
      totalMatches: qualMatches + playoffMatches,
      prelimMatches: qualMatches + playoffMatches - 1,
      totalRounds: qualRounds + playoffRounds,
    };
  }

  if (format === "round_robin_top4") {
    const qualMatches = (n * (n - 1)) / 2;
    const qualRounds = n % 2 === 0 ? n - 1 : n;
    const playoffMatches = n >= 4 ? 3 : 1;
    const playoffRounds = n >= 4 ? 2 : 1;
    return {
      format,
      totalMatches: qualMatches + playoffMatches,
      prelimMatches: qualMatches + playoffMatches - 1,
      totalRounds: qualRounds + playoffRounds,
    };
  }

  if (format === "round_robin_top2") {
    const qualMatches = (n * (n - 1)) / 2;
    const qualRounds = n % 2 === 0 ? n - 1 : n;
    return {
      format,
      totalMatches: qualMatches + 1,
      prelimMatches: qualMatches,
      totalRounds: qualRounds + 1,
    };
  }

  const mMatches =
    format === "qual_4_top8"
      ? 4
      : format === "qual_3_top8"
        ? 3
        : format === "qual_1_top8" || format === "qual_1_top4"
          ? 1
          : 2;
  const topK = format.endsWith("top8") ? 8 : format.endsWith("top4") ? 4 : 2;
  const dummyGroups = groupSizes.map((groupSize, groupIndex) =>
    Array.from(
      { length: groupSize },
      (_, teamIndex) => `group-${groupIndex}-team-${teamIndex}`
    )
  );
  const groupedRounds = dummyGroups.length > 0
    ? buildGroupedQualificationRounds(dummyGroups.flat(), dummyGroups, mMatches)
    : [];
  const ungroupedRounds = groupSizes.length === 0
    ? buildQualificationRounds(
        Array.from({ length: n }, (_, index) => `team-${index}`),
        mMatches
      )
    : [];
  const qualMatches = groupSizes.length > 0
    ? groupedRounds.reduce((total, round) => total + round.length, 0)
    : ungroupedRounds.reduce((total, round) => total + round.length, 0);
  const qualRounds = groupSizes.length > 0
    ? groupedRounds.length
    : ungroupedRounds.length;
  const playoffMatches = topK === 8 ? 7 : topK === 4 ? 3 : 1;
  const playoffRounds = topK === 8 ? 3 : topK === 4 ? 2 : 1;

  return {
    format,
    totalMatches: qualMatches + playoffMatches,
    prelimMatches: qualMatches + playoffMatches - 1,
    totalRounds: qualRounds + playoffRounds,
  };
}

function getDivisionFormatSpec(
  div: DivisionConfig,
  format: Schedule2Format
): FormatSpec {
  const groupSizes = (div.preliminaryGroups[div.gender] ?? []).map((group) => group.length);
  if (
    isCompactMensBadmintonDivision(div) &&
    format === "qual_2_top8" &&
    groupSizes.length === 0
  ) {
    const dummyTeams = Array.from({ length: div.teamIds.length }, (_, index) => `team-${index}`);
    const qualificationRounds = buildQualificationRounds(dummyTeams, 2).slice(0, 2);
    const qualificationMatches = qualificationRounds.reduce((sum, round) => sum + round.length, 0);
    return {
      format,
      totalMatches: qualificationMatches + 7,
      prelimMatches: qualificationMatches + 6,
      totalRounds: 5,
    };
  }
  if (
    div.sport.sportId === "badminton" &&
    div.gender === "female" &&
    format === "qual_1_top4" &&
    groupSizes.length === 0
  ) {
    // A single preliminary wave: 10 matches for 21 teams, with one bye,
    // followed by two semi-finals and a final.
    const qualificationMatches = Math.floor(div.teamIds.length / 2);
    return {
      format,
      totalMatches: qualificationMatches + 3,
      prelimMatches: qualificationMatches + 2,
      totalRounds: 3,
    };
  }
  return getFormatSpec(div.teamIds.length, format, groupSizes);
}

function getOrderedFormatLadder(n: number, prelimDays = 6): Schedule2Format[] {
  if (n === 2) {
    return ["best_of_5", "best_of_3", "single_elimination"];
  }
  if (n === 3) {
    return ["double_round_robin_top4", "round_robin_top2", "double_elimination", "single_elimination"];
  }
  if (n <= 5) {
    if (prelimDays <= 2) {
      return [
        "double_elimination",
        "round_robin_top2",
        "single_elimination",
      ];
    }
    if (prelimDays <= 4) {
      return [
        "round_robin_top4",
        "double_elimination",
        "round_robin_top2",
        "single_elimination",
      ];
    }
    return [
      "double_round_robin_top4",
      "round_robin_top4",
      "double_elimination",
      "round_robin_top2",
      "single_elimination",
    ];
  }
  if (n <= 8) {
    if (prelimDays <= 2) {
      return [
        "qual_1_top4",
        "single_elimination",
      ];
    }
    if (prelimDays <= 4) {
      return [
        "qual_2_top4",
        "round_robin_top4",
        "double_elimination",
        "qual_1_top4",
        "single_elimination",
      ];
    }
    if (prelimDays <= 5) {
      return [
        "round_robin_top4",
        "qual_2_top4",
        "double_elimination",
        "qual_1_top4",
        "single_elimination",
      ];
    }
    return [
      "double_round_robin_top4",
      "round_robin_top4",
      "qual_2_top4",
      "double_elimination",
      "qual_1_top4",
      "single_elimination",
    ];
  }
  // N >= 9: Scale qualification rounds with tournament days, prioritizing 2+ prelim rounds + Top 8 Quarter-finals
  if (prelimDays <= 4) {
    return [
      "qual_1_top8",
      "single_elimination",
      "qual_1_top4",
    ];
  }
  if (prelimDays <= 5) {
    return [
      "qual_2_top8",
      "qual_1_top8",
      "single_elimination",
      "qual_1_top4",
    ];
  }
  if (prelimDays <= 7) {
    return [
      "qual_3_top8",
      "qual_2_top8",
      "qual_2_top4",
      "qual_1_top8",
      "single_elimination",
      "qual_1_top4",
    ];
  }
  const list: Schedule2Format[] = [];
  if (n >= 10) list.push("qual_4_top8");
  if (n >= 9) list.push("qual_3_top8");
  list.push("qual_2_top8");
  list.push("qual_2_top4");
  list.push("qual_1_top8");
  list.push("single_elimination");
  list.push("qual_1_top4");
  return list;
}

function isCompactMensBadmintonDivision(div: DivisionConfig): boolean {
  return div.sport.sportId === "badminton" && div.gender === "male" && div.teamIds.length === 25;
}

function getDivisionFormatLadder(
  div: DivisionConfig,
  prelimDays: number,
  tournamentDays: number
): Schedule2Format[] {
  const base = getOrderedFormatLadder(div.teamIds.length, prelimDays);
  const configuredGroups = div.preliminaryGroups[div.gender] ?? [];
  const hasFourFootballGroups =
    div.sport.sportId === "football" &&
    configuredGroups.length === 4 &&
    div.teamIds.length >= 8;

  // For a seven-day gala, cap the draw to a practical two-round men's
  // qualification path and a one-round women's path. This protects room for
  // quarter-finals, semi-finals, and Finals Day across all six sports.
  if (tournamentDays === 7 && div.gender === "female" && div.teamIds.length > 4) {
    return ["qual_1_top4"];
  }
  if (tournamentDays === 7 && hasFourFootballGroups) {
    return ["qual_2_top8", "qual_1_top8"];
  }
  if (
    tournamentDays === 7 &&
    div.gender === "male" &&
    div.teamIds.length >= 8 &&
    (div.sport.sportId === "cricket" || div.sport.sportId === "badminton")
  ) {
    // These two divisions are the main tournament draws: do not silently
    // downgrade them to a single qualification round when the seven-day
    // optimizer is balancing the shared class calendar.
    return ["qual_2_top8"];
  }
  if (
    tournamentDays === 7 &&
    div.gender === "male" &&
    div.teamIds.length >= 8
  ) {
    // Basketball, Tug of War, and Table Tennis use one preliminary wave
    // to preserve enough shared class time for the longer cricket/football
    // formats and the explicitly requested two-round men's badminton draw.
    return ["qual_1_top8", "qual_1_top4"];
  }

  // Retain the established compact women's badminton format outside the
  // dedicated seven-day DCS policy as well.
  if (tournamentDays !== 7 && div.sport.sportId === "badminton" && div.gender === "female" && div.teamIds.length > 8) {
    return ["qual_1_top4"];
  }

  if (hasFourFootballGroups) {
    // Football's four configured groups always send their top two teams to
    // the Top 8. Never step this division down to a generic Top 4 or knockout.
    if (prelimDays <= 4) return ["qual_1_top8"];
    if (prelimDays <= 5) return ["qual_2_top8", "qual_1_top8"];
    if (prelimDays <= 7) return ["qual_3_top8", "qual_2_top8", "qual_1_top8"];
    return ["qual_4_top8", "qual_3_top8", "qual_2_top8", "qual_1_top8"];
  }

  if (div.sport.sportId !== "cricket" || tournamentDays < 6 || div.teamIds.length < 8) {
    return base;
  }

  // Cricket tournaments lasting six or more days must retain at least two
  // qualification rounds and a Top 8 playoff whenever eight teams are entered.
  if (prelimDays <= 5) return ["qual_2_top8"];
  if (prelimDays <= 7) return ["qual_3_top8", "qual_2_top8"];
  return ["qual_4_top8", "qual_3_top8", "qual_2_top8"];
}

function estimateMinPrelimDaysForFormat(
  div: DivisionConfig,
  format: Schedule2Format,
  prelimDays: number
): number {
  const n = div.teamIds.length;
  const spec = getDivisionFormatSpec(div, format);
  const prelimRounds = Math.max(0, spec.totalRounds - 1);
  if (prelimRounds === 0) return 0;

  // Estimate match counts per preliminary round
  const roundSizes: number[] = [];
  if (
    format === "qual_4_top8" ||
    format === "qual_3_top8" ||
    format === "qual_2_top8" ||
    format === "qual_2_top4" ||
    format === "qual_1_top8" ||
    format === "qual_1_top4" ||
    format === "qual_2_top2" ||
    format === "round_robin_top4" ||
    format === "round_robin_top2" ||
    format === "double_round_robin_top4"
  ) {
    const mPerTeam =
      format === "double_round_robin_top4"
        ? (n - 1) * 2
        : format === "round_robin_top4" || format === "round_robin_top2"
          ? n - 1
          : format === "qual_4_top8"
            ? 4
            : format === "qual_3_top8"
              ? 3
              : format === "qual_1_top8" || format === "qual_1_top4"
                ? 1
                : 2;
    const configuredGroups = div.preliminaryGroups[div.gender] ?? [];
    const dummyGroups = configuredGroups.map((group, groupIndex) =>
      group.map((_, teamIndex) => `group-${groupIndex}-team-${teamIndex}`)
    );
    const dummyTeams = dummyGroups.length > 0
      ? dummyGroups.flat()
      : Array.from({ length: n }, (_, i) => String(i));
    const isSingleWaveWomensBadminton =
      div.sport.sportId === "badminton" &&
      div.gender === "female" &&
      format === "qual_1_top4" &&
      dummyGroups.length === 0;
    const dummyRounds = dummyGroups.length > 0
      ? buildGroupedQualificationRounds(dummyTeams, dummyGroups, mPerTeam)
      : buildQualificationRounds(dummyTeams, mPerTeam);
    const isTwoRoundMensBadminton =
      isCompactMensBadmintonDivision(div) &&
      format === "qual_2_top8" &&
      dummyGroups.length === 0;
    if (isSingleWaveWomensBadminton) {
      roundSizes.push(Math.floor(n / 2));
    } else if (isTwoRoundMensBadminton) {
      for (const round of dummyRounds.slice(0, 2)) roundSizes.push(round.length);
    } else {
      for (const r of dummyRounds) roundSizes.push(r.length);
    }
    if (format.endsWith("top8")) roundSizes.push(4, 2);
    else if (format.endsWith("top4")) roundSizes.push(2);
  } else if (format === "single_elimination") {
    const bracketSize = 1 << Math.ceil(Math.log2(n));
    const prelimMatchCount = n - bracketSize / 2;
    if (prelimMatchCount > 0) roundSizes.push(prelimMatchCount);
    let remTeams = bracketSize / 2;
    while (remTeams > 2) {
      roundSizes.push(remTeams / 2);
      remTeams /= 2;
    }
  } else if (format === "double_elimination") {
    const bracketSize = 1 << Math.ceil(Math.log2(n));
    const r0 = Math.max(1, n - bracketSize / 2);
    roundSizes.push(r0);
    const remMatches = Math.max(0, spec.prelimMatches - r0);
    const remRounds = Math.max(1, prelimRounds - 1);
    const perRound = Math.ceil(remMatches / remRounds);
    let left = remMatches;
    for (let i = 0; i < remRounds; i++) {
      const sz = i === remRounds - 1 ? left : Math.min(left, perRound);
      if (sz > 0) roundSizes.push(sz);
      left = Math.max(0, left - sz);
    }
  } else {
    const avg = Math.ceil(spec.prelimMatches / prelimRounds);
    for (let i = 0; i < prelimRounds; i++) roundSizes.push(avg);
  }

  // Simulate greedy day consumption respecting daily slot capacity, wave clock time, and maxRoundsPerDay
  let dayIdx = 1;
  let usedSlotsOnDay = 0;
  let usedMinutesOnDay = 0;
  let usedRoundsOnDay = 0;
  const venueCount = Math.max(1, div.venues.length);

  for (let rIdx = 0; rIdx < roundSizes.length; rIdx++) {
    let rem = roundSizes[rIdx];
    while (rem > 0) {
      if (dayIdx > prelimDays) return prelimDays + 1;
      const cap = div.dayCapacity.get(dayIdx) ?? 0;
      const maxR = cap > 0 ? Math.max(1, div.maxRoundsPerDay.get(dayIdx) ?? 1) : 0;
      const ivs = div.dayIntervals.get(dayIdx) ?? [];
      const daySpan = ivs.length > 0 ? ivs[ivs.length - 1].end - ivs[0].start : 0;
      const avail = cap - usedSlotsOnDay;
      if (avail <= 0 || usedRoundsOnDay >= maxR) {
        dayIdx++;
        usedSlotsOnDay = 0;
        usedMinutesOnDay = 0;
        usedRoundsOnDay = 0;
        continue;
      }
      const take = Math.min(rem, avail);
      const waves = Math.ceil(take / venueCount);
      const waveSpan = waves * (div.duration + div.buffer) - div.buffer;
      if (usedMinutesOnDay + waveSpan > daySpan && usedSlotsOnDay > 0) {
        dayIdx++;
        usedSlotsOnDay = 0;
        usedMinutesOnDay = 0;
        usedRoundsOnDay = 0;
        continue;
      }
      rem -= take;
      usedSlotsOnDay += take;
      usedMinutesOnDay += waveSpan;
      if (rem === 0) {
        usedRoundsOnDay++;
        const hasMoreRounds = rIdx < roundSizes.length - 1;
        if (hasMoreRounds && usedMinutesOnDay + DEFAULT_TARGET_REST + div.duration > daySpan) {
          usedRoundsOnDay = maxR;
        } else {
          usedMinutesOnDay += DEFAULT_TARGET_REST;
        }
      } else {
        dayIdx++;
        usedSlotsOnDay = 0;
        usedMinutesOnDay = 0;
        usedRoundsOnDay = 0;
      }
    }
  }
  return dayIdx;
}

function getUpgradeFormatPool(n: number): Schedule2Format[] {
  if (n <= 2) return ["single_elimination"];
  if (n <= 5) {
    return [
      "double_round_robin_top4",
      "round_robin_top4",
      "double_elimination",
      "round_robin_top2",
      "single_elimination",
    ];
  }
  if (n <= 8) {
    return [
      "double_round_robin_top4",
      "round_robin_top4",
      "qual_2_top4",
      "double_elimination",
      "qual_1_top4",
      "single_elimination",
    ];
  }
  return [
    "qual_4_top8",
    "qual_3_top8",
    "qual_2_top8",
    "qual_2_top4",
    "qual_1_top8",
    "qual_1_top4",
    "single_elimination",
  ];
}

function chooseMaxFunFormats(parsed: ParsedSchedule2Input): Map<string, Schedule2Format> {
  const formats = new Map<string, Schedule2Format>();
  const prelimDays = parsed.prelimEndDay;

  for (const div of parsed.divisions) {
    const ladder = getDivisionFormatLadder(div, prelimDays, parsed.days);
    let picked: Schedule2Format = ladder[ladder.length - 1];

    for (const candidate of ladder) {
      const spec = getDivisionFormatSpec(div, candidate);
      const neededPrelimRounds = Math.max(0, spec.totalRounds - 1);
      const fitsVenue = div.prelimCapacity >= spec.prelimMatches;
      const fitsSeq = div.totalSeqRoundCapacity >= neededPrelimRounds;
      const fitsDays = estimateMinPrelimDaysForFormat(div, candidate, prelimDays) <= prelimDays;
      if (fitsVenue && fitsSeq && fitsDays) {
        picked = candidate;
        break;
      }
    }
    formats.set(div.key, picked);
  }

  // Ensure every enabled division (men and women separately) hits >= 5 preliminary matches per playable day whenever capacity permits.
  const divDesiredPrelim = new Map<string, number>();
  for (const div of parsed.divisions) {
    let desired = 0;
    for (let d = 1; d <= prelimDays; d++) {
      const cap = div.dayCapacity.get(d) ?? 0;
      desired += Math.min(5, cap);
    }
    divDesiredPrelim.set(div.key, desired);
  }

  // Keep per-sport aggregate map for the global budget step-down guard
  const sportIds = [...new Set(parsed.divisions.map((d) => d.sport.sportId))];
  const sportDesiredPrelim = new Map<string, number>();
  for (const sId of sportIds) {
    const sDivs = parsed.divisions.filter((d) => d.sport.sportId === sId);
    let desired = 0;
    for (let d = 1; d <= prelimDays; d++) {
      const capSum = sDivs.reduce((sum, div) => sum + (div.dayCapacity.get(d) ?? 0), 0);
      desired += Math.min(5, capSum);
    }
    sportDesiredPrelim.set(sId, desired);
  }

  // Compute global match budget upfront so upgrades never force other divisions to step down from max-fun formats
  const preUniqueTeams = new Set(parsed.divisions.flatMap((d) => d.teamIds));
  let preTotalDaySpan = 0;
  for (let d = 1; d <= prelimDays; d++) {
    const win = parsed.dayWindows.get(d);
    if (win) preTotalDaySpan += win.end - win.start;
  }
  const preAvgSpan = preTotalDaySpan / prelimDays;
  const preMaxPerTeam = Math.max(prelimDays, Math.floor((preAvgSpan / 58) * prelimDays * 0.95));
  const preGlobalBudget = Math.max(
    parsed.divisions.reduce((sum, d) => sum + d.teamIds.length - 1, 0),
    Math.floor((preUniqueTeams.size * preMaxPerTeam) / 2)
  );

  const tryUpgradeDivision = (
    div: DivisionConfig,
    desiredCount: number,
    marginFactor: number,
    daySlack = 0
  ) => {
    const n = div.teamIds.length;
    const getDivPrelim = () => getDivisionFormatSpec(div, formats.get(div.key)!).prelimMatches;

    while (getDivPrelim() < desiredCount) {
      const currFmt = formats.get(div.key)!;
      const currSpec = getDivisionFormatSpec(div, currFmt);
      const deficit = desiredCount - currSpec.prelimMatches;
      let bestUpgrade: { fmt: Schedule2Format; score: number } | null = null;

      const allowedFormats = new Set(getDivisionFormatLadder(div, prelimDays, parsed.days));
      for (const candidate of getUpgradeFormatPool(n)) {
        if (candidate === currFmt || (parsed.days === 7 && !allowedFormats.has(candidate))) continue;
        if (
          div.sport.sportId === "football" &&
          (div.preliminaryGroups[div.gender] ?? []).length === 4 &&
          !candidate.endsWith("top8")
        ) {
          continue;
        }
        const spec = getDivisionFormatSpec(div, candidate);
        const gain = spec.prelimMatches - currSpec.prelimMatches;
        if (gain <= 0) continue;
        const neededPrelimRounds = Math.max(0, spec.totalRounds - 1);
        const fitsVenue = div.prelimCapacity >= spec.prelimMatches * marginFactor;
        const fitsSeq = div.totalSeqRoundCapacity >= neededPrelimRounds + daySlack;
        const fitsDays =
          estimateMinPrelimDaysForFormat(div, candidate, prelimDays) <=
          Math.max(1, prelimDays - daySlack);
        // Respect day-count format ceilings so upgrades never introduce Round 3+/4+ bottlenecks
        if (prelimDays <= 5 && (candidate === "qual_3_top8" || candidate === "qual_4_top8" || candidate === "double_round_robin_top4")) continue;
        if (prelimDays < 8 && candidate === "qual_4_top8") continue;
        if (!fitsVenue || !fitsSeq || !fitsDays) continue;

        const meetsNeed = gain >= deficit ? 10_000 : 0;
        const overshootPenalty = Math.max(0, gain - deficit);
        const playoffBonus = candidate.endsWith("top8") ? 500 : candidate.endsWith("top4") ? 200 : 0;
        const rank = meetsNeed + playoffBonus + Math.min(gain, deficit) * 50 - overshootPenalty * 10;
        if (!bestUpgrade || rank > bestUpgrade.score) {
          bestUpgrade = { fmt: candidate, score: rank };
        }
      }

      if (!bestUpgrade) break;
      const currTotal = parsed.divisions.reduce(
        (sum, d) => sum + getDivisionFormatSpec(d, formats.get(d.key)!).totalMatches,
        0
      );
      const nextSpec = getDivisionFormatSpec(div, bestUpgrade.fmt);
      if (currTotal + (nextSpec.totalMatches - currSpec.totalMatches) > preGlobalBudget) break;
      formats.set(div.key, bestUpgrade.fmt);
    }
  };

  if (prelimDays > 4) {
    for (const div of parsed.divisions) {
      tryUpgradeDivision(
        div,
        divDesiredPrelim.get(div.key) ?? 0,
        prelimDays >= 6 ? 1.15 : 1.0,
        prelimDays >= 6 ? 1 : 0
      );
    }
  }
  // On 7+ day events (prelimDays >= 6), give wide-capacity divisions a 6/day buffer so early front-loading doesn't starve Day 5-6 below 5
  if (prelimDays >= 6) {
    for (const div of parsed.divisions) {
      let comfortableTarget = 0;
      for (let d = 1; d <= prelimDays; d++) {
        const cap = div.dayCapacity.get(d) ?? 0;
        comfortableTarget += Math.min(cap >= 6 ? 6 : 5, cap);
      }
      tryUpgradeDivision(div, comfortableTarget, 1.35, 1);
    }
  }

  // Global cross-sport team bandwidth guard (step down heaviest if teams cannot physically play all matches)
  const uniqueTeams = new Set(parsed.divisions.flatMap((d) => d.teamIds));
  let totalDaySpan = 0;
  for (let d = 1; d <= prelimDays; d++) {
    const win = parsed.dayWindows.get(d);
    if (win) totalDaySpan += win.end - win.start;
  }
  const avgPrelimSpan = totalDaySpan / prelimDays;
  const maxTeamMatchesPerTeam = Math.max(
    prelimDays,
    Math.floor((avgPrelimSpan / 58) * prelimDays * 0.95)
  );
  const globalMatchBudget = Math.max(
    parsed.divisions.reduce((sum, d) => sum + d.teamIds.length - 1, 0),
    Math.floor((uniqueTeams.size * maxTeamMatchesPerTeam) / 2)
  );

  let totalPlannedMatches = parsed.divisions.reduce(
    (sum, d) => sum + getDivisionFormatSpec(d, formats.get(d.key)!).totalMatches,
    0
  );

  while (totalPlannedMatches > globalMatchBudget) {
    let bestStepDiv: DivisionConfig | null = null;
    let bestNextFmt: Schedule2Format | null = null;
    let bestPriority = -Infinity;

    for (const div of parsed.divisions) {
      const currFmt = formats.get(div.key)!;
      const ladder = getDivisionFormatLadder(div, prelimDays, parsed.days);
      const currIdx = ladder.indexOf(currFmt);
      if (currIdx === -1 || currIdx >= ladder.length - 1) continue;

      const nextFmt = ladder[currIdx + 1];
      const currTotal = getDivisionFormatSpec(div, currFmt).totalMatches;
      const nextTotal = getDivisionFormatSpec(div, nextFmt).totalMatches;
      const saving = currTotal - nextTotal;
      // Prefer trimming 4-match/3-match leagues down before stripping Top-8 / Top-4 Semi-finals or dropping a sport below 5/day
      const sDivs = parsed.divisions.filter((d) => d.sport.sportId === div.sport.sportId);
      const currSportPrelim = sDivs.reduce(
        (sum, d) => sum + getDivisionFormatSpec(d, formats.get(d.key)!).prelimMatches,
        0
      );
      const nextSportPrelim = currSportPrelim - saving;
      const floorNeeded = sportDesiredPrelim.get(div.sport.sportId) ?? 0;
      const dropsBelowFloor = currSportPrelim >= floorNeeded && nextSportPrelim < floorNeeded ? -50_000 : 0;
      const keepsTop8Bonus =
        currFmt.endsWith("top8") && !nextFmt.endsWith("top8") ? -100_000 : 0;
      const keepsPlayoffsBonus =
        currFmt === "qual_4_top8"
          ? 20_000
          : currFmt === "qual_3_top8"
            ? 10_000
            : currFmt === "qual_2_top8"
              ? 2_000
              : 0;
      const priority = keepsTop8Bonus + keepsPlayoffsBonus + saving + dropsBelowFloor;
      if (priority > bestPriority) {
        bestPriority = priority;
        bestStepDiv = div;
        bestNextFmt = nextFmt;
      }
    }

    if (!bestStepDiv || !bestNextFmt) break;
    formats.set(bestStepDiv.key, bestNextFmt);
    totalPlannedMatches = parsed.divisions.reduce(
      (sum, d) => sum + getDivisionFormatSpec(d, formats.get(d.key)!).totalMatches,
      0
    );
  }

  return formats;
}

function buildSingleEliminationDraw(
  div: DivisionConfig,
  rand: () => number
): DrawBuildResult {
  const ordered = shuffleList(div.teamIds, rand);
  const n = ordered.length;
  let size = 1;
  while (size < n) size *= 2;
  const rounds = Math.max(1, Math.round(Math.log2(size)));

  const byeIndices = new Set<number>();
  for (let k = 0; k < size - n; k++) {
    byeIndices.add(size - 1 - 2 * k);
  }
  const slots: Array<string | null> = [];
  let cursor = 0;
  for (let i = 0; i < size; i++) {
    slots.push(byeIndices.has(i) ? null : ordered[cursor++]);
  }

  const gTag = div.gender === "male" ? "m" : "f";
  const matches: Match[] = [];
  let feeds: Feed[] = [];

  for (let p = 0; p < size / 2; p++) {
    const a = slots[2 * p];
    const b = slots[2 * p + 1];
    if (a && b) {
      const m = createMatchShell({
        id: `s2-${div.sport.sportId}-${gTag}-r1-m${String(p + 1).padStart(2, "0")}`,
        sportId: div.sport.sportId,
        gender: div.gender,
        round: 0,
        rounds,
        roundName: getEliminationRoundName(0, rounds),
        index: p,
        feeders: [{ team: a }, { team: b }],
      });
      matches.push(m);
      feeds.push({ match: m.id, outcome: "winner" });
    } else {
      feeds.push({ team: (a ?? b)! });
    }
  }

  for (let rd = 1; rd < rounds; rd++) {
    const nextFeeds: Feed[] = [];
    for (let i = 0; i < feeds.length / 2; i++) {
      const m = createMatchShell({
        id: `s2-${div.sport.sportId}-${gTag}-r${rd + 1}-m${String(i + 1).padStart(2, "0")}`,
        sportId: div.sport.sportId,
        gender: div.gender,
        round: rd,
        rounds,
        roundName: getEliminationRoundName(rd, rounds),
        index: i,
        feeders: [feeds[2 * i], feeds[2 * i + 1]],
      });
      matches.push(m);
      nextFeeds.push({ match: m.id, outcome: "winner" });
    }
    feeds = nextFeeds;
  }

  return {
    matches,
    format: "single_elimination",
    openingMatchIds: findOpeningMatchIds(matches),
  };
}

function buildSeriesDraw(
  div: DivisionConfig,
  totalGames: 3 | 5,
  rand: () => number
): DrawBuildResult {
  const [teamA, teamB] = shuffleList(div.teamIds, rand);
  const gTag = div.gender === "male" ? "m" : "f";
  const matches: Match[] = [];
  for (let g = 0; g < totalGames; g++) {
    const isFinal = g === totalGames - 1;
    matches.push(
      createMatchShell({
        id: `s2-${div.sport.sportId}-${gTag}-ser-m${String(g + 1).padStart(2, "0")}`,
        sportId: div.sport.sportId,
        gender: div.gender,
        round: g,
        rounds: totalGames,
        roundName: isFinal ? "Final" : `Series Match ${g + 1}`,
        index: 0,
        feeders:
          g % 2 === 0
            ? [{ team: teamA }, { team: teamB }]
            : [{ team: teamB }, { team: teamA }],
      })
    );
  }
  return {
    matches,
    format: totalGames === 5 ? "best_of_5" : "best_of_3",
    openingMatchIds: findOpeningMatchIds(matches),
  };
}

function buildDoubleEliminationDraw(
  div: DivisionConfig,
  rand: () => number
): DrawBuildResult {
  const ordered = shuffleList(div.teamIds, rand);
  const n = ordered.length;
  if (n < 3) return buildSingleEliminationDraw(div, rand);

  let size = 1;
  while (size < n) size *= 2;
  const wbRounds = Math.round(Math.log2(size));

  const byeIndices = new Set<number>();
  for (let k = 0; k < size - n; k++) {
    byeIndices.add(size - 1 - 2 * k);
  }
  const slots: Array<string | null> = [];
  let cursor = 0;
  for (let i = 0; i < size; i++) {
    slots.push(byeIndices.has(i) ? null : ordered[cursor++]);
  }

  const gTag = div.gender === "male" ? "m" : "f";
  const allMatches: Match[] = [];
  const roundLevel = new Map<string, number>();

  const wbLosersByRound: Feed[][] = [];
  let wbFeeds: Feed[] = [];
  const r0Losers: Feed[] = [];

  for (let p = 0; p < size / 2; p++) {
    const a = slots[2 * p];
    const b = slots[2 * p + 1];
    if (a && b) {
      const m = createMatchShell({
        id: `s2-${div.sport.sportId}-${gTag}-wb-r1-m${String(p + 1).padStart(2, "0")}`,
        sportId: div.sport.sportId,
        gender: div.gender,
        round: 0,
        rounds: 1,
        roundName: getEliminationRoundName(0, wbRounds, "Winners"),
        index: p,
        feeders: [{ team: a }, { team: b }],
      });
      allMatches.push(m);
      roundLevel.set(m.id, 0);
      wbFeeds.push({ match: m.id, outcome: "winner" });
      r0Losers.push({ match: m.id, outcome: "loser" });
    } else {
      wbFeeds.push({ team: (a ?? b)! });
    }
  }
  wbLosersByRound.push(r0Losers);

  for (let rd = 1; rd < wbRounds; rd++) {
    const nextFeeds: Feed[] = [];
    const rdLosers: Feed[] = [];
    for (let i = 0; i < wbFeeds.length / 2; i++) {
      const f0 = wbFeeds[2 * i];
      const f1 = wbFeeds[2 * i + 1];
      const lv0 = "match" in f0 ? (roundLevel.get(f0.match) ?? 0) + 1 : 0;
      const lv1 = "match" in f1 ? (roundLevel.get(f1.match) ?? 0) + 1 : 0;
      const lv = Math.max(lv0, lv1);

      const m = createMatchShell({
        id: `s2-${div.sport.sportId}-${gTag}-wb-r${rd + 1}-m${String(i + 1).padStart(2, "0")}`,
        sportId: div.sport.sportId,
        gender: div.gender,
        round: lv,
        rounds: 1,
        roundName: getEliminationRoundName(rd, wbRounds, "Winners"),
        index: i,
        feeders: [f0, f1],
      });
      allMatches.push(m);
      roundLevel.set(m.id, lv);
      nextFeeds.push({ match: m.id, outcome: "winner" });
      rdLosers.push({ match: m.id, outcome: "loser" });
    }
    wbFeeds = nextFeeds;
    wbLosersByRound.push(rdLosers);
  }

  const wbChampionFeed = wbFeeds[0];

  interface LbItem {
    feed: Feed;
    level: number;
  }
  const toLbItem = (f: Feed): LbItem => ({
    feed: f,
    level: "match" in f ? (roundLevel.get(f.match) ?? 0) + 1 : 0,
  });

  let lbPool: LbItem[] = wbLosersByRound[0].map(toLbItem);
  let lbRoundCounter = 0;

  const makeLbMatch = (a: LbItem, b: LbItem, lbRoundIdx: number, matchIdx: number): LbItem => {
    const lv = Math.max(a.level, b.level);
    const m = createMatchShell({
      id: `s2-${div.sport.sportId}-${gTag}-lb-r${lbRoundIdx + 1}-m${String(matchIdx + 1).padStart(2, "0")}`,
      sportId: div.sport.sportId,
      gender: div.gender,
      round: lv,
      rounds: 1,
      roundName: "Losers Qualifiers",
      index: matchIdx,
      feeders: [a.feed, b.feed],
    });
    allMatches.push(m);
    roundLevel.set(m.id, lv);
    return { feed: { match: m.id, outcome: "winner" }, level: lv + 1 };
  };

  for (let rd = 1; rd < wbRounds; rd++) {
    const incoming = [...wbLosersByRound[rd]].reverse().map(toLbItem);

    while (lbPool.length > Math.max(1, incoming.length)) {
      const pairsToPlay = Math.min(
        Math.floor(lbPool.length / 2),
        lbPool.length - incoming.length
      );
      if (pairsToPlay <= 0) break;
      const nextPool: LbItem[] = [];
      for (let i = 0; i < pairsToPlay; i++) {
        nextPool.push(makeLbMatch(lbPool[2 * i], lbPool[2 * i + 1], lbRoundCounter, i));
      }
      for (let i = pairsToPlay * 2; i < lbPool.length; i++) {
        nextPool.push(lbPool[i]);
      }
      lbPool = nextPool;
      lbRoundCounter++;
    }

    const pairCount = Math.min(lbPool.length, incoming.length);
    if (pairCount > 0) {
      const nextPool: LbItem[] = [];
      for (let i = 0; i < pairCount; i++) {
        nextPool.push(makeLbMatch(lbPool[i], incoming[i], lbRoundCounter, i));
      }
      for (let i = pairCount; i < lbPool.length; i++) nextPool.push(lbPool[i]);
      for (let i = pairCount; i < incoming.length; i++) nextPool.push(incoming[i]);
      lbPool = nextPool;
      lbRoundCounter++;
    } else {
      lbPool = [...lbPool, ...incoming];
    }
  }

  while (lbPool.length > 1) {
    const nextPool: LbItem[] = [];
    const pairs = Math.floor(lbPool.length / 2);
    for (let i = 0; i < pairs; i++) {
      nextPool.push(makeLbMatch(lbPool[2 * i], lbPool[2 * i + 1], lbRoundCounter, i));
    }
    if (lbPool.length % 2 === 1) {
      nextPool.push(lbPool[lbPool.length - 1]);
    }
    lbPool = nextPool;
    lbRoundCounter++;
  }

  const lbMatches = allMatches.filter((m) => m.id.includes("-lb-"));
  const lastLb = lbMatches[lbMatches.length - 1];
  if (lastLb) {
    const sameRound = lbMatches.filter((m) => m.round === lastLb.round);
    if (sameRound.length === 1) lastLb.roundName = "Losers Final";
  }

  const maxPrelimRound = allMatches.reduce((max, m) => Math.max(max, m.round), 0);
  const grandFinalRound = maxPrelimRound + 1;
  const totalRounds = grandFinalRound + 1;

  allMatches.push(
    createMatchShell({
      id: `s2-${div.sport.sportId}-${gTag}-gf-m01`,
      sportId: div.sport.sportId,
      gender: div.gender,
      round: grandFinalRound,
      rounds: totalRounds,
      roundName: "Grand Final",
      index: 0,
      feeders: [wbChampionFeed, lbPool[0].feed],
    })
  );

  for (const m of allMatches) {
    m.rounds = totalRounds;
  }

  return {
    matches: allMatches,
    format: "double_elimination",
    openingMatchIds: findOpeningMatchIds(allMatches),
  };
}

function buildQualificationPlayoffDraw(
  div: DivisionConfig,
  format: Exclude<Schedule2Format, "single_elimination" | "double_elimination" | "best_of_3" | "best_of_5">,
  rand: () => number
): DrawBuildResult {
  const ordered = shuffleList(div.teamIds, rand);
  const n = ordered.length;
  const gTag = div.gender === "male" ? "m" : "f";
  const groupId = `${div.sport.sportId}-${gTag}-qual`;

  let matchesPerTeam = 2;
  let topK: 2 | 4 | 8 = 2;

  if (format === "double_round_robin_top4") {
    matchesPerTeam = (n - 1) * 2;
    topK = n >= 4 ? 4 : 2;
  } else if (format === "round_robin_top4") {
    matchesPerTeam = n - 1;
    topK = n >= 4 ? 4 : 2;
  } else if (format === "round_robin_top2") {
    matchesPerTeam = n - 1;
    topK = 2;
  } else if (format === "qual_4_top8") {
    matchesPerTeam = 4;
    topK = 8;
  } else if (format === "qual_3_top8") {
    matchesPerTeam = 3;
    topK = 8;
  } else if (format === "qual_2_top8") {
    matchesPerTeam = 2;
    topK = 8;
  } else if (format === "qual_2_top4") {
    matchesPerTeam = 2;
    topK = 4;
  } else if (format === "qual_1_top8") {
    matchesPerTeam = 1;
    topK = 8;
  } else if (format === "qual_1_top4") {
    matchesPerTeam = 1;
    topK = 4;
  } else if (format === "qual_2_top2") {
    matchesPerTeam = 2;
    topK = 2;
  }

  const configuredGroups = div.preliminaryGroups[div.gender] ?? [];
  const hasFourGroups = configuredGroups.length === 4;
  const groupLabels = ["ga", "gb", "gc", "gd"];
  const teamToGroupId = new Map<string, string>();
  if (hasFourGroups) {
    configuredGroups.forEach((group, gIdx) => {
      const gId = `${div.sport.sportId}-${gTag}-${groupLabels[gIdx]}`;
      for (const classId of group) {
        teamToGroupId.set(`${classId}-${gTag}`, gId);
        teamToGroupId.set(classId, gId);
      }
    });
  }
  const isSingleWaveWomensBadminton =
    div.sport.sportId === "badminton" &&
    div.gender === "female" &&
    format === "qual_1_top4" &&
    configuredGroups.length === 0;
  const isTwoRoundMensBadminton =
    isCompactMensBadmintonDivision(div) &&
    format === "qual_2_top8" &&
    configuredGroups.length === 0;
  const qualRounds = isSingleWaveWomensBadminton
    ? [
        Array.from(
          { length: Math.floor(ordered.length / 2) },
          (_, index): [string, string] => [ordered[index * 2], ordered[index * 2 + 1]]
        ),
      ]
    : isTwoRoundMensBadminton
      ? buildQualificationRounds(ordered, matchesPerTeam).slice(0, 2)
      : configuredGroups.length > 0
        ? buildGroupedQualificationRounds(ordered, configuredGroups, matchesPerTeam)
        : buildQualificationRounds(ordered, matchesPerTeam);
  const playoffRoundsCount = topK === 8 ? 3 : topK === 4 ? 2 : 1;
  const totalRounds = qualRounds.length + playoffRoundsCount;

  const matches: Match[] = [];

  qualRounds.forEach((pairs, rIdx) => {
    const roundName = `Round ${rIdx + 1}`;
    pairs.forEach(([home, away], mIdx) => {
      const homeG = hasFourGroups ? teamToGroupId.get(home) : undefined;
      const awayG = hasFourGroups ? teamToGroupId.get(away) : undefined;
      const matchGroupId =
        hasFourGroups && homeG && homeG === awayG ? homeG : groupId;
      matches.push(
        createMatchShell({
          id: `s2-${div.sport.sportId}-${gTag}-q-r${rIdx + 1}-m${String(mIdx + 1).padStart(2, "0")}`,
          sportId: div.sport.sportId,
          gender: div.gender,
          round: rIdx,
          rounds: totalRounds,
          roundName,
          index: mIdx,
          feeders: [{ team: home }, { team: away }],
          groupId: matchGroupId,
        })
      );
    });
  });

  let currentRound = qualRounds.length;
  let bracketFeeds: Feed[] = [];

  if (topK === 8) {
    // When 4 groups are configured (e.g., Football), Top 2 qualify from each group (8 teams total)
    const qfFeeds: Array<[Feed, Feed]> = hasFourGroups
      ? [
        [
          { group: `${div.sport.sportId}-${gTag}-ga`, rank: 1 },
          { group: `${div.sport.sportId}-${gTag}-gb`, rank: 2 },
        ],
        [
          { group: `${div.sport.sportId}-${gTag}-gb`, rank: 1 },
          { group: `${div.sport.sportId}-${gTag}-ga`, rank: 2 },
        ],
        [
          { group: `${div.sport.sportId}-${gTag}-gc`, rank: 1 },
          { group: `${div.sport.sportId}-${gTag}-gd`, rank: 2 },
        ],
        [
          { group: `${div.sport.sportId}-${gTag}-gd`, rank: 1 },
          { group: `${div.sport.sportId}-${gTag}-gc`, rank: 2 },
        ],
      ]
      : [
        [{ group: groupId, rank: 1 }, { group: groupId, rank: 8 }],
        [{ group: groupId, rank: 4 }, { group: groupId, rank: 5 }],
        [{ group: groupId, rank: 2 }, { group: groupId, rank: 7 }],
        [{ group: groupId, rank: 3 }, { group: groupId, rank: 6 }],
      ];
    for (let i = 0; i < qfFeeds.length; i++) {
      const qf = createMatchShell({
        id: `s2-${div.sport.sportId}-${gTag}-qf-m${String(i + 1).padStart(2, "0")}`,
        sportId: div.sport.sportId,
        gender: div.gender,
        round: currentRound,
        rounds: totalRounds,
        roundName: "Quarter-final",
        index: i,
        feeders: qfFeeds[i],
      });
      matches.push(qf);
      bracketFeeds.push({ match: qf.id, outcome: "winner" });
    }
    currentRound++;
  } else if (topK === 4) {
    bracketFeeds = [
      { group: groupId, rank: 1 },
      { group: groupId, rank: 4 },
      { group: groupId, rank: 2 },
      { group: groupId, rank: 3 },
    ];
  } else {
    bracketFeeds = [
      { group: groupId, rank: 1 },
      { group: groupId, rank: 2 },
    ];
  }

  if (topK >= 4) {
    const sfFeeds: Feed[] = [];
    for (let i = 0; i < 2; i++) {
      const sf = createMatchShell({
        id: `s2-${div.sport.sportId}-${gTag}-sf-m${String(i + 1).padStart(2, "0")}`,
        sportId: div.sport.sportId,
        gender: div.gender,
        round: currentRound,
        rounds: totalRounds,
        roundName: "Semi-final",
        index: i,
        feeders: [bracketFeeds[2 * i], bracketFeeds[2 * i + 1]],
      });
      matches.push(sf);
      sfFeeds.push({ match: sf.id, outcome: "winner" });
    }
    currentRound++;
    bracketFeeds = sfFeeds;
  }

  matches.push(
    createMatchShell({
      id: `s2-${div.sport.sportId}-${gTag}-gf-m01`,
      sportId: div.sport.sportId,
      gender: div.gender,
      round: currentRound,
      rounds: totalRounds,
      roundName: "Final",
      index: 0,
      feeders: [bracketFeeds[0], bracketFeeds[1]],
    })
  );

  return {
    matches,
    format,
    openingMatchIds: findOpeningMatchIds(matches),
  };
}

function buildDrawForDivision(
  div: DivisionConfig,
  format: Schedule2Format,
  rand: () => number
): DrawBuildResult {
  if (format === "single_elimination") return buildSingleEliminationDraw(div, rand);
  if (format === "best_of_5") return buildSeriesDraw(div, 5, rand);
  if (format === "best_of_3") return buildSeriesDraw(div, 3, rand);
  if (format === "double_elimination") return buildDoubleEliminationDraw(div, rand);
  return buildQualificationPlayoffDraw(div, format, rand);
}

interface PlacementAttemptResult {
  success: boolean;
  matches: Match[];
  score: number;
  minRest: number | null;
  earlyOpeningCount: number;
  totalOpeningCount: number;
  failedDivisionKey?: string;
  error?: string;
}

function runPlacementAttempt(
  parsed: ParsedSchedule2Input,
  formats: Map<string, Schedule2Format>,
  seed: number,
  fixedMatches: Match[] = []
): PlacementAttemptResult {
  const rand = createRng(seed);
  const divMap = new Map(parsed.divisions.map((d) => [d.key, d]));
  const allMatches: Match[] = [];
  const openingMatchIds = new Set<string>();
  const divDayCount = new Map<string, number>();

  for (const div of parsed.divisions) {
    const draw = buildDrawForDivision(div, formats.get(div.key)!, rand);
    allMatches.push(...draw.matches);
    for (const id of draw.openingMatchIds) openingMatchIds.add(id);
  }

  const byId = new Map(allMatches.map((m) => [m.id, m]));
  const groupMatches = new Map<string, Match[]>();
  const sportPrelimCounts = new Map<string, number>();

  for (const m of allMatches) {
    if (m.groupId) {
      const list = groupMatches.get(m.groupId) ?? [];
      list.push(m);
      groupMatches.set(m.groupId, list);
    }
    if (m.round < m.rounds - 1) {
      sportPrelimCounts.set(m.sportId, (sportPrelimCounts.get(m.sportId) ?? 0) + 1);
    }
  }

  const prelimDays = parsed.prelimEndDay;
  const preferredOpeningDay = Math.min(2, prelimDays);
  const earlyDeadlineDay = Math.min(3, prelimDays);
  const frontLoadDays = Math.min(4, Math.max(1, prelimDays - 1));
  const totalPrelimAllSports = [...sportPrelimCounts.values()].reduce((s, c) => s + c, 0);

  // Compute balanced, front-loaded daily targets (maximize Days 1-4 while keeping every day active)
  const globalDayTargets = new Map<number, number>();
  {
    const weights = Array.from({ length: prelimDays }, (_, idx) => {
      const dayNum = idx + 1;
      if (prelimDays <= 2) return 1;
      if (prelimDays <= 4) return 1.15;
      if (dayNum <= 4) return 1.5;
      if (dayNum === prelimDays) return 0.65;
      return 0.85;
    });
    const wSum = weights.reduce((s, w) => s + w, 0);
    let allocated = 0;
    for (let d = 1; d <= prelimDays; d++) {
      const raw = (totalPrelimAllSports * weights[d - 1]) / wSum;
      const val = d === prelimDays
        ? Math.max(1, totalPrelimAllSports - allocated)
        : Math.max(1, Math.round(raw));
      globalDayTargets.set(d, val);
      allocated += val;
    }
  }

  // Compute per-sport daily targets: enforce a >=5 preliminary matches/day floor first whenever volume & capacity allow.
  const sportDayTargets = new Map<string, Map<number, number>>();
  {
    const sportIds = [...new Set(parsed.divisions.map((d) => d.sport.sportId))];
    for (const sId of sportIds) {
      const sDivs = parsed.divisions.filter((d) => d.sport.sportId === sId);
      const sportTotal = sportPrelimCounts.get(sId) ?? 0;
      const sTargets = new Map<number, number>();
      const capByDay = new Map<number, number>();
      const playableSportDays: number[] = [];

      for (let d = 1; d <= prelimDays; d++) {
        const capSum = sDivs.reduce((acc, div) => acc + (div.dayCapacity.get(d) ?? 0), 0);
        capByDay.set(d, capSum);
        sTargets.set(d, 0);
        if (capSum > 0) playableSportDays.push(d);
      }

      let rem = sportTotal;
      // Pass 1: Lift every playable day evenly toward the daily floor (up to min(5, capSum))
      const evenFloor = playableSportDays.length > 0
        ? Math.min(5, Math.floor(sportTotal / playableSportDays.length))
        : 0;
      for (const d of playableSportDays) {
        const capSum = capByDay.get(d) ?? 0;
        const take = Math.min(evenFloor, capSum, rem);
        sTargets.set(d, take);
        rem -= take;
      }
      // Fill remaining playable days up to 5 (early days first so partial floors concentrate cleanly)
      for (let lvl = evenFloor + 1; lvl <= 5 && rem > 0; lvl++) {
        for (const d of playableSportDays) {
          if (rem <= 0) break;
          const capSum = capByDay.get(d) ?? 0;
          const cur = sTargets.get(d) ?? 0;
          if (cur < lvl && cur < capSum) {
            sTargets.set(d, cur + 1);
            rem--;
          }
        }
      }
      // Pass 2: Distribute remaining volume across playable days up to 8/day
      const desiredCeiling = Math.min(8, Math.max(5, Math.ceil(sportTotal / Math.max(1, playableSportDays.length))));
      while (rem > 0) {
        const nextDay = playableSportDays
          .filter((d) => (sTargets.get(d) ?? 0) < Math.min(desiredCeiling, capByDay.get(d) ?? 0))
          .sort((a, b) => (sTargets.get(a) ?? 0) - (sTargets.get(b) ?? 0) || a - b)[0];
        if (nextDay === undefined) break;
        sTargets.set(nextDay, (sTargets.get(nextDay) ?? 0) + 1);
        rem--;
      }
      // Pass 3: Overflow > 8 only if fixture volume exceeds 8 * playableDays
      while (rem > 0) {
        const nextDay = playableSportDays
          .filter((d) => (sTargets.get(d) ?? 0) < (capByDay.get(d) ?? 0))
          .sort((a, b) => (sTargets.get(a) ?? 0) - (sTargets.get(b) ?? 0) || a - b)[0];
        if (nextDay === undefined) break;
        sTargets.set(nextDay, (sTargets.get(nextDay) ?? 0) + 1);
        rem--;
      }
      sportDayTargets.set(sId, sTargets);
    }
  }

  // Give every playable division-day a five-match floor when fixture volume allows.
  const divDayTargets = new Map<string, Map<number, number>>();
  for (const div of parsed.divisions) {
    const divMatchesList = allMatches.filter(
      (m) => m.sportId === div.sport.sportId && m.gender === div.gender && m.round < m.rounds - 1
    );
    const divPrelimCount = divMatchesList.length;
    const dTargets = new Map<number, number>();
    const weights = new Map<number, number>();
    const playableDays: number[] = [];
    for (let d = 1; d <= prelimDays; d++) {
      const cap = div.dayCapacity.get(d) ?? 0;
      if (cap <= 0) {
        dTargets.set(d, 0);
        continue;
      }
      playableDays.push(d);
      weights.set(
        d,
        prelimDays <= 2
          ? 1
          : d === prelimDays
            ? (prelimDays > 6 ? 0.7 : 0.85)
            : d <= 4 && prelimDays > 6
              ? 1.35
              : d <= frontLoadDays
                ? 1.18
                : 1
      );
    }

    const dailyMinimum = playableDays.length > 0
      ? Math.min(5, Math.floor(divPrelimCount / playableDays.length))
      : 0;
    for (const day of playableDays) {
      dTargets.set(day, Math.min(dailyMinimum, div.dayCapacity.get(day) ?? 0));
    }

    let remaining = Math.max(
      0,
      divPrelimCount - [...dTargets.values()].reduce((sum, count) => sum + count, 0)
    );
    while (remaining > 0) {
      const nextDay = playableDays
        .filter((day) => (dTargets.get(day) ?? 0) < (div.dayCapacity.get(day) ?? 0))
        .sort((a, b) => {
          const aRatio = (dTargets.get(a) ?? 0) / (weights.get(a) ?? 1);
          const bRatio = (dTargets.get(b) ?? 0) / (weights.get(b) ?? 1);
          return aRatio - bRatio || a - b;
        })[0];
      if (nextDay === undefined) break;
      dTargets.set(nextDay, (dTargets.get(nextDay) ?? 0) + 1);
      remaining--;
    }

    divDayTargets.set(div.key, dTargets);
  }

  // Compute latest allowed day per match preserving room for all remaining rounds of that division
  const latestDayByMatch = new Map<string, number>();

  for (const m of allMatches) {
    const isFinal = !m.isExhibition && m.round >= 0 && m.round === m.rounds - 1;
    if (isFinal) {
      latestDayByMatch.set(m.id, parsed.days);
      continue;
    }
    const div = divMap.get(`${m.sportId}:${m.gender}`)!;
    const remPrelimRounds = Math.max(0, m.rounds - 2 - m.round);
    let lastPlayableDay = 1;
    for (let d = (parsed.days <= 5 ? parsed.days : parsed.prelimEndDay); d >= 1; d--) {
      if ((div.dayCapacity.get(d) ?? 0) > 0) {
        lastPlayableDay = d;
        break;
      }
    }
    if (remPrelimRounds === 0) {
      latestDayByMatch.set(m.id, lastPlayableDay);
      continue;
    }
    let accum = 0;
    let latestDay = 1;
    for (let d = (parsed.days <= 5 ? parsed.days : parsed.prelimEndDay); d >= 1; d--) {
      const hasSlots = (div.dayCapacity.get(d) ?? 0) > 0;
      const capD = hasSlots ? Math.max(1, div.maxAdaptiveRoundsPerDay.get(d) ?? 1) : 0;
      if (!hasSlots) continue;
      if (accum + (capD - 1) >= remPrelimRounds) {
        latestDay = d;
        break;
      }
      accum += capD;
      latestDay = Math.max(1, d - 1);
    }
    latestDayByMatch.set(m.id, Math.min(latestDay, lastPlayableDay));
  }

  const finalsPlaced: Match[] = [];

  const venuePlaced = new Map<string, Match[]>();
  const teamPlaced = new Map<string, Match[]>();
  const classPlaced = new Map<string, Match[]>();
  const divRoundPlaced = new Map<string, Match[]>();
  const sportDayCount = new Map<string, number>();
  const dayCount = new Map<number, number>();
  const classDayCount = new Map<string, number>();

  // Schedule 3 fixed matches occupy real slots before any remaining division
  // is placed. They participate in venue, team, class, and daily-load checks.
  for (const fixed of fixedMatches) {
    if (!fixed.venueId) continue;
    const fixedVenueMatches = venuePlaced.get(fixed.venueId) ?? [];
    fixedVenueMatches.push(fixed);
    venuePlaced.set(fixed.venueId, fixedVenueMatches);
    for (const teamId of [fixed.home, fixed.away]) {
      if (!teamId) continue;
      const fixedTeamMatches = teamPlaced.get(teamId) ?? [];
      fixedTeamMatches.push(fixed);
      teamPlaced.set(teamId, fixedTeamMatches);
      const classId = teamId.replace(/-[mf]$/, "");
      const fixedClassMatches = classPlaced.get(classId) ?? [];
      fixedClassMatches.push(fixed);
      classPlaced.set(classId, fixedClassMatches);
      classDayCount.set(
        `${classId}:${fixed.day}`,
        (classDayCount.get(`${classId}:${fixed.day}`) ?? 0) + 1
      );
    }
    sportDayCount.set(
      `${fixed.sportId}:${fixed.day}`,
      (sportDayCount.get(`${fixed.sportId}:${fixed.day}`) ?? 0) + 1
    );
    divDayCount.set(
      `${fixed.sportId}:${fixed.gender}:${fixed.day}`,
      (divDayCount.get(`${fixed.sportId}:${fixed.gender}:${fixed.day}`) ?? 0) + 1
    );
    dayCount.set(fixed.day, (dayCount.get(fixed.day) ?? 0) + 1);
  }

  const getKnownTeams = (m: Match): string[] => {
    const teams: string[] = [];
    for (const f of m.feeders) {
      if ("team" in f) teams.push(f.team);
    }
    return teams;
  };

  // Strict Round-by-Round invariant: all matches in round r-1 of a division finish before round r starts
  const getPreviousRoundBoundary = (
    m: Match
  ): { maxEndAbs: number; maxDay: number } => {
    if (m.round === 0) return { maxEndAbs: 0, maxDay: 1 };
    const divKey = `${m.sportId}:${m.gender}`;
    const prevList = divRoundPlaced.get(`${divKey}:${m.round - 1}`) ?? [];
    let maxEndAbs = 0;
    let maxDay = 1;
    for (const pm of prevList) {
      maxEndAbs = Math.max(maxEndAbs, absMin(pm.day, pm.end));
      maxDay = Math.max(maxDay, pm.day);
    }
    return { maxEndAbs, maxDay };
  };

  const getFeedersMaxEnd = (m: Match): number => {
    let maxEnd = 0;
    for (const f of m.feeders) {
      if ("match" in f) {
        const fm = byId.get(f.match);
        if (fm && fm.venueId) maxEnd = Math.max(maxEnd, absMin(fm.day, fm.end));
      } else if ("group" in f) {
        for (const gm of groupMatches.get(f.group) ?? []) {
          if (gm.venueId) maxEnd = Math.max(maxEnd, absMin(gm.day, gm.end));
        }
      }
    }
    return maxEnd;
  };

  interface SlotCheck {
    ok: boolean;
    minGap: number;
    crossGenderClash: boolean;
  }

  const canPlaceAt = (
    m: Match,
    div: DivisionConfig,
    day: number,
    start: number,
    venueId: string,
    restFloor: number,
    prevRoundBoundary: { maxEndAbs: number; maxDay: number }
  ): SlotCheck => {
    const end = start + div.duration;
    const sAbs = absMin(day, start);
    const eAbs = absMin(day, end);
    const hasCustomSchedule3Matches = fixedMatches.some(
      (f) => !f.isExhibition && f.id.startsWith("s3-")
    );
    const effectiveRestFloor = hasCustomSchedule3Matches
      ? Math.max(restFloor, 60)
      : restFloor;

    // Official tournament schedule starts after the opening exhibition match finishes
    const exhibitionMatchOnDay = fixedMatches.find(
      (f) => f.isExhibition && f.day === day
    );
    if (exhibitionMatchOnDay && !m.isExhibition && start < exhibitionMatchOnDay.end) {
      return { ok: false, minGap: -1, crossGenderClash: false };
    }

    // Strict Round-by-Round non-mixing rule: Round r starts only after Round r-1 of this division finishes
    if (m.round > 0 && prevRoundBoundary.maxEndAbs > 0) {
      if (day < prevRoundBoundary.maxDay) {
        return { ok: false, minGap: -1, crossGenderClash: false };
      }
      if (sAbs < prevRoundBoundary.maxEndAbs + effectiveRestFloor) {
        return { ok: false, minGap: -1, crossGenderClash: false };
      }
    }

    const feederEnd = getFeedersMaxEnd(m);
    if (feederEnd > 0 && sAbs < feederEnd + effectiveRestFloor) {
      return { ok: false, minGap: -1, crossGenderClash: false };
    }

    // Venue buffer check
    for (const o of venuePlaced.get(venueId) ?? []) {
      if (o.day !== day) continue;
      const oDiv = divMap.get(`${o.sportId}:${o.gender}`);
      const buf = Math.max(div.buffer, oDiv?.buffer ?? 5);
      if (start < o.end + buf && o.start < end + buf) {
        return { ok: false, minGap: -1, crossGenderClash: false };
      }
    }

    // Team overlap & rest check across all sports
    let minGap = Infinity;
    const knownTeams = getKnownTeams(m);
    for (const teamId of knownTeams) {
      // Exhibition match rule: if a team plays the opening Cricket exhibition match on `day`,
      // it must not play a second Cricket match on that same day.
      if (m.sportId === "cricket") {
        const hasExhibitionSameDay = (teamPlaced.get(teamId) ?? []).some(
          (o) => o.isExhibition && o.sportId === "cricket" && o.day === day
        );
        if (hasExhibitionSameDay) {
          return { ok: false, minGap: -1, crossGenderClash: false };
        }
      }
      for (const o of teamPlaced.get(teamId) ?? []) {
        const os = absMin(o.day, o.start);
        const oe = absMin(o.day, o.end);
        const gap = sAbs >= oe ? sAbs - oe : os >= eAbs ? os - eAbs : -1;
        if (gap < effectiveRestFloor) {
          return { ok: false, minGap: gap, crossGenderClash: false };
        }
        minGap = Math.min(minGap, gap);
      }
    }

    let crossGenderClash = false;
    for (const teamId of knownTeams) {
      const classId = teamId.replace(/-[mf]$/, "");
      for (const o of classPlaced.get(classId) ?? []) {
        if (o.gender === m.gender) continue;
        const os = absMin(o.day, o.start);
        const oe = absMin(o.day, o.end);
        const gap = sAbs >= oe ? sAbs - oe : os >= eAbs ? os - eAbs : -1;
        if (gap < effectiveRestFloor) {
          if (parsed.days === 7) {
            return { ok: false, minGap: gap, crossGenderClash: true };
          }
          crossGenderClash = true;
        } else {
          minGap = Math.min(minGap, gap);
        }
      }
    }

    return { ok: true, minGap, crossGenderClash };
  };

  interface ChosenSlot {
    day: number;
    start: number;
    venueId: string;
    cost: number;
    minGap: number;
  }

  // Strict global wave ordering: process round 0 across all divisions, then round 1, ..., then Finals
  const maxRoundAcrossAll = allMatches.reduce((mx, m) => Math.max(mx, m.round), 0);
  let minAchievedRest: number | null = null;
  let totalPenalty = 0;

  const avgDailyMinutesByDiv = new Map<string, number>();
  for (const div of parsed.divisions) {
    let totalMin = 0;
    let playableDays = 0;
    for (let d = 1; d <= prelimDays; d++) {
      const ivs = div.dayIntervals.get(d) ?? [];
      if (ivs.length > 0 && (div.dayCapacity.get(d) ?? 0) > 0) {
        playableDays++;
        for (const iv of ivs) totalMin += iv.end - iv.start;
      }
    }
    avgDailyMinutesByDiv.set(div.key, playableDays > 0 ? totalMin / playableDays : 0);
  }

  // Give matches a seeded tie-break rank. The previous deterministic index order
  // repeatedly made the same early class choices across placement retries, so
  // later matches could be stranded even when another ordering was feasible.
  // A precomputed rank keeps Array.sort's comparator stable and lets each seeded
  // placement attempt explore a genuinely different within-wave ordering.
  const matchOrderRank = new Map(allMatches.map((match) => [match.id, rand()]));

  // Build ordered queue: non-finals grouped strictly by round (0, 1, 2...), then all Finals
  const orderedMatches: Match[] = [];
  for (let r = 0; r <= maxRoundAcrossAll; r++) {
    const wave = allMatches
      .filter((m) => m.round === r && m.round < m.rounds - 1)
      .sort((a, b) => {
        const aOpen = openingMatchIds.has(a.id) ? 0 : 1;
        const bOpen = openingMatchIds.has(b.id) ? 0 : 1;
        if (aOpen !== bOpen) return aOpen - bOpen;

        const aDiv = divMap.get(`${a.sportId}:${a.gender}`)!;
        const bDiv = divMap.get(`${b.sportId}:${b.gender}`)!;
        if (parsed.days === 7) {
          const sevenDayPriority = (sportId: string) =>
            sportId === "cricket" ? 0
              : sportId === "football" ? 1
                : sportId === "badminton" ? 2
                  : sportId === "basketball" ? 3
                    : sportId === "tugofwar" ? 4
                      : sportId === "tabletennis" ? 5 : 6;
          const aPriority = sevenDayPriority(a.sportId);
          const bPriority = sevenDayPriority(b.sportId);
          if (aPriority !== bPriority) return aPriority - bPriority;
        }
        // Place narrow time-window divisions (e.g. 2h Badminton/Table Tennis) first so wide-window sports don't block their only slots
        const aNarrow = (avgDailyMinutesByDiv.get(aDiv.key) ?? 999) <= 150 ? 0 : 1;
        const bNarrow = (avgDailyMinutesByDiv.get(bDiv.key) ?? 999) <= 150 ? 0 : 1;
        if (aNarrow !== bNarrow) return aNarrow - bNarrow;

        const aTight = aDiv.prelimCapacity <= 45 ? 0 : 1;
        const bTight = bDiv.prelimCapacity <= 45 ? 0 : 1;
        if (aTight !== bTight) return aTight - bTight;

        if (aDiv.duration !== bDiv.duration) {
          return bDiv.duration - aDiv.duration;
        }

        // Among same-duration sports (e.g. 10m Table Tennis vs 10m Tug of War), place tighter/shared-venue division first
        const aLatest = latestDayByMatch.get(a.id) ?? parsed.prelimEndDay;
        const bLatest = latestDayByMatch.get(b.id) ?? parsed.prelimEndDay;
        if (aLatest !== bLatest) return aLatest - bLatest;

        if (aDiv.prelimCapacity !== bDiv.prelimCapacity) {
          return aDiv.prelimCapacity - bDiv.prelimCapacity;
        }

        const divisionOrder = a.sportId.localeCompare(b.sportId) || a.gender.localeCompare(b.gender);
        if (divisionOrder !== 0) return divisionOrder;
        return (matchOrderRank.get(a.id) ?? 0) - (matchOrderRank.get(b.id) ?? 0);
      });
    orderedMatches.push(...wave);
  }
  const finalsWave = allMatches
    .filter((m) => m.round === m.rounds - 1)
    .sort((a, b) => a.sportId.localeCompare(b.sportId) || a.gender.localeCompare(b.gender));
  orderedMatches.push(...finalsWave);

  for (const match of orderedMatches) {
    const div = divMap.get(`${match.sportId}:${match.gender}`)!;
    const isFinal = match.round === match.rounds - 1;
    const prevRoundBoundary = getPreviousRoundBoundary(match);
    const minDay = isFinal ? parsed.days : Math.max(1, prevRoundBoundary.maxDay);
    const maxDay =
      isFinal || parsed.days <= 5
        ? parsed.days
        : parsed.prelimEndDay;
    const targetLatestDay = latestDayByMatch.get(match.id) ?? maxDay;
    const isOpening = openingMatchIds.has(match.id);
    const knownTeams = getKnownTeams(match);
    const feederEnd = getFeedersMaxEnd(match);

    const pickBestSlot = (): ChosenSlot | null => {
      let bestSlot: ChosenSlot | null = null;
      let bestCost = Infinity;
      for (const restFloor of ADAPTIVE_REST_TIERS) {
        const restPenalty =
          restFloor >= 45 ? 0 : restFloor >= 40 ? 60_000 : restFloor >= 35 ? 250_000 : 1_000_000;

        for (let day = minDay; day <= maxDay; day++) {
          const intervals = div.dayIntervals.get(day) ?? [];
          if (intervals.length === 0) continue;

          const divOnDay = divDayCount.get(`${div.key}:${day}`) ?? 0;
          const divDayTarget = divDayTargets.get(div.key)?.get(day) ?? 4;
          const globalDayTarget = globalDayTargets.get(day) ?? Math.ceil(totalPrelimAllSports / prelimDays);
          const totalOnDay = dayCount.get(day) ?? 0;
          const isSemiFinal = match.rounds >= 3 && match.round === match.rounds - 2;

          let dayBaseCost = restPenalty;

          if (!isFinal && day > targetLatestDay) {
            dayBaseCost += (day - targetLatestDay) * 2_000_000;
          }

          if (isOpening && !isFinal) {
            if (day > earlyDeadlineDay) {
              dayBaseCost += 280_000 + (day - earlyDeadlineDay) * 450_000;
            } else if (day > preferredOpeningDay) {
              // Strongly prefer first 2 days so every team plays every sport in Days 1-2
              dayBaseCost += 260_000;
            } else {
              for (const t of knownTeams) {
                const cId = t.replace(/-[mf]$/, "");
                dayBaseCost += (classDayCount.get(`${cId}:${day}`) ?? 0) * 150;
              }
            }
          }

          if (!isFinal) {
            // Front-load maximum matches into the first 4 days while respecting per-sport/division daily floors (4-5+ matches/day)
            dayBaseCost += day <= frontLoadDays ? day * 2_200 : day * 3_500 + (day - frontLoadDays) * 14_000;

            // Per-division (sport + gender) daily quota keeps every day active without starving later days
            if (divOnDay >= divDayTarget) {
              dayBaseCost += (divOnDay - divDayTarget + 1) * 24_000;
            }

            const sportOnDay = sportDayCount.get(`${match.sportId}:${day}`) ?? 0;
            const sportTarget = sportDayTargets.get(match.sportId)?.get(day) ?? 6;
            if (sportOnDay >= sportTarget) {
              dayBaseCost += (sportOnDay - sportTarget + 1) * 22_000;
            }
            if (sportOnDay >= 8) {
              dayBaseCost += (sportOnDay - 7) * 100_000;
            }

            // Secondary global daily balance across all sports
            if (totalOnDay >= globalDayTarget) {
              dayBaseCost += (totalOnDay - globalDayTarget + 1) * 5_500;
            }

            // Soft Semi-final anchor toward penultimate day when quota allows
            if (isSemiFinal) {
              dayBaseCost += (parsed.prelimEndDay - day) * 800;
            } else if (parsed.days >= 6 && day > 4) {
              // Prefer completing preliminaries within 4 days, using Day 5 only when needed
              dayBaseCost += (day - 4) * 1_500;
            }

            for (const t of knownTeams) {
              const tCount = (teamPlaced.get(t) ?? []).filter((x) => x.day === day).length;
              dayBaseCost += tCount * 300;
            }
          }

          const dayJitter = rand() * 30;
          if (dayBaseCost + dayJitter >= bestCost) {
            continue;
          }

          const roundMinAbs =
            match.round > 0 && prevRoundBoundary.maxEndAbs > 0
              ? prevRoundBoundary.maxEndAbs + restFloor
              : 0;
          const minAbsForMatch = Math.max(
            roundMinAbs,
            feederEnd > 0 ? feederEnd + restFloor : 0
          );

          const remPrelimRounds = !isFinal ? Math.max(0, match.rounds - 2 - match.round) : 0;
          let laterAdaptiveRounds = 0;
          if (!isFinal && remPrelimRounds > 0) {
            for (let ld = day + 1; ld <= parsed.prelimEndDay; ld++) {
              laterAdaptiveRounds += div.maxAdaptiveRoundsPerDay.get(ld) ?? 0;
            }
          }
          const neededSameDayAfter = Math.max(0, remPrelimRounds - laterAdaptiveRounds);
          const minRestFloor = ADAPTIVE_REST_TIERS[ADAPTIVE_REST_TIERS.length - 1];
          const dayLastEnd = intervals[intervals.length - 1].end;
          const maxEndForRemainingRounds =
            neededSameDayAfter > 0
              ? dayLastEnd - neededSameDayAfter * (div.duration + minRestFloor)
              : Infinity;

          for (const iv of intervals) {
            const minAbsDay = Math.floor(minAbsForMatch / 1440) + 1;
            if (minAbsForMatch > 0 && day < minAbsDay) continue;
            const ivMinStart =
              minAbsForMatch > 0 && day === minAbsDay
                ? Math.max(iv.start, Math.ceil((minAbsForMatch % 1440) / TIME_STEP) * TIME_STEP)
                : iv.start;
            for (
              let start = ivMinStart;
              start + div.duration <= iv.end && start + div.duration <= maxEndForRemainingRounds;
              start += TIME_STEP
            ) {
              const timeBaseCost =
                dayBaseCost +
                dayJitter +
                (start - iv.start) * (isFinal ? 0.5 : 0.25);
              if (timeBaseCost >= bestCost) {
                break;
              }

              for (let vIdx = 0; vIdx < div.venues.length; vIdx++) {
                const venue = div.venues[vIdx];
                const check = canPlaceAt(
                  match,
                  div,
                  day,
                  start,
                  venue.id,
                  restFloor,
                  prevRoundBoundary
                );
                if (!check.ok) continue;

                let cost = timeBaseCost + vIdx * 5;
                if (check.crossGenderClash) cost += 2_500;

                // On Finals Day, stagger Finals cleanly so different sports don't all clash at the same minute
                if (isFinal) {
                  const end = start + div.duration;
                  let concurrentFinals = 0;
                  for (const fm of finalsPlaced) {
                    if (start < fm.end && fm.start < end) concurrentFinals++;
                  }
                  cost += concurrentFinals * 1_500;
                }

                if (Number.isFinite(check.minGap)) {
                  if (check.minGap < 45) cost += (45 - check.minGap) * 500;
                  else if (check.minGap > 180 && check.minGap < 600) cost += 40;
                }

                if (cost < bestCost) {
                  bestCost = cost;
                  bestSlot = {
                    day,
                    start,
                    venueId: venue.id,
                    cost,
                    minGap: check.minGap,
                  };
                }
              }
            }
          }
        }

        if (bestSlot) return bestSlot;
      }
      return bestSlot;
    };

    const chosen = pickBestSlot();
    if (!chosen) {
      return {
        success: false,
        matches: [],
        score: Infinity,
        minRest: null,
        earlyOpeningCount: 0,
        totalOpeningCount: openingMatchIds.size,
        failedDivisionKey: div.key,
        error: `Could not fit ${div.sport.name} (${div.gender}) ${match.roundName} match ${match.id} within the configured days, hours, venues, and rest constraints.`,
      };
    }

    match.day = chosen.day;
    match.start = chosen.start;
    match.end = chosen.start + div.duration;
    match.venueId = chosen.venueId;

    if (Number.isFinite(chosen.minGap)) {
      minAchievedRest =
        minAchievedRest === null
          ? chosen.minGap
          : Math.min(minAchievedRest, chosen.minGap);
    }
    totalPenalty += Math.max(0, chosen.cost);

    const divRoundKey = `${match.sportId}:${match.gender}:${match.round}`;
    const drList = divRoundPlaced.get(divRoundKey) ?? [];
    drList.push(match);
    divRoundPlaced.set(divRoundKey, drList);

    const vList = venuePlaced.get(chosen.venueId) ?? [];
    vList.push(match);
    venuePlaced.set(chosen.venueId, vList);

    for (const t of knownTeams) {
      const tList = teamPlaced.get(t) ?? [];
      tList.push(match);
      teamPlaced.set(t, tList);

      const cId = t.replace(/-[mf]$/, "");
      const cList = classPlaced.get(cId) ?? [];
      cList.push(match);
      classPlaced.set(cId, cList);
      classDayCount.set(`${cId}:${chosen.day}`, (classDayCount.get(`${cId}:${chosen.day}`) ?? 0) + 1);
    }

    sportDayCount.set(
      `${match.sportId}:${chosen.day}`,
      (sportDayCount.get(`${match.sportId}:${chosen.day}`) ?? 0) + 1
    );
    divDayCount.set(
      `${div.key}:${chosen.day}`,
      (divDayCount.get(`${div.key}:${chosen.day}`) ?? 0) + 1
    );
    dayCount.set(chosen.day, (dayCount.get(chosen.day) ?? 0) + 1);
    if (isFinal) {
      finalsPlaced.push(match);
    }
  }

  let day2OpeningCount = 0;
  let earlyOpeningCount = 0;
  for (const id of openingMatchIds) {
    const m = byId.get(id);
    if (m && m.day <= preferredOpeningDay) day2OpeningCount++;
    if (m && m.day <= earlyDeadlineDay) earlyOpeningCount++;
  }

  const prelimCounts = Array.from(
    { length: prelimDays },
    (_, i) => dayCount.get(i + 1) ?? 0
  );
  const mean = prelimCounts.reduce((s, c) => s + c, 0) / prelimDays;
  const variance = prelimCounts.reduce((s, c) => s + (c - mean) ** 2, 0);

  let divShortfall = 0;
  let divMinShortfall = 0;
  for (const div of parsed.divisions) {
    const dTargets = divDayTargets.get(div.key);
    if (!dTargets) continue;
    for (let d = 1; d <= prelimDays; d++) {
      const target = dTargets.get(d) ?? 0;
      const actual = divDayCount.get(`${div.key}:${d}`) ?? 0;
      divShortfall += Math.abs(actual - target);
      const minTarget = Math.min(5, target);
      if (actual < minTarget) {
        divMinShortfall += minTarget - actual;
      }
    }
  }

  let sportShortfall = 0;
  let sportBelowFour = 0;
  let sportOverage = 0;
  for (const [sId, sTargets] of sportDayTargets) {
    for (let d = 1; d <= prelimDays; d++) {
      const target = Math.min(5, sTargets.get(d) ?? 0);
      const actual = sportDayCount.get(`${sId}:${d}`) ?? 0;
      if (actual < target) {
        sportShortfall += target - actual;
      }
      const floorFour = Math.min(4, target);
      if (actual < floorFour) {
        sportBelowFour += floorFour - actual;
      }
      if (actual > 8) {
        sportOverage += actual - 8;
      }
    }
  }

  const openingMisses = openingMatchIds.size - earlyOpeningCount;
  const day2OpeningMisses = openingMatchIds.size - day2OpeningCount;
  const score =
    openingMisses * 500_000 +
    day2OpeningMisses * 300_000 +
    (minAchievedRest !== null && minAchievedRest < DEFAULT_TARGET_REST
      ? (DEFAULT_TARGET_REST - minAchievedRest) * 50_000
      : 0) +
    sportBelowFour * 120_000 +
    sportShortfall * 40_000 +
    divMinShortfall * 40_000 +
    sportOverage * 80_000 +
    divShortfall * 4_000 +
    variance * 500 +
    totalPenalty * 0.01;

  const sorted = [...allMatches].sort(
    (a, b) => a.day - b.day || a.start - b.start || a.id.localeCompare(b.id)
  );

  return {
    success: true,
    matches: sorted,
    score,
    minRest: minAchievedRest,
    earlyOpeningCount,
    totalOpeningCount: openingMatchIds.size,
  };
}

export function validateSchedule2(
  matches: Match[],
  tournament: Tournament,
  options: { minRestFloor?: number } = {}
): Schedule2Violation[] {
  const parsed = parseSchedule2Input(tournament);
  const violations: Schedule2Violation[] = [];
  if (parsed.errors.length > 0) {
    return violations;
  }

  const minRestFloor = options.minRestFloor ?? 30;
  const divMap = new Map(parsed.divisions.map((d) => [d.key, d]));
  const byId = new Map(matches.map((m) => [m.id, m]));
  const groupMatches = new Map<string, Match[]>();
  const byDivisionRound = new Map<string, Match[]>();

  for (const m of matches) {
    if (m.groupId) {
      const list = groupMatches.get(m.groupId) ?? [];
      list.push(m);
      groupMatches.set(m.groupId, list);
    }
    if (m.venueId) {
      const key = `${m.sportId}:${m.gender}:${m.round}`;
      const list = byDivisionRound.get(key) ?? [];
      list.push(m);
      byDivisionRound.set(key, list);
    }
  }

  // Strict Round-by-Round check per division: Round r cannot start before Round r-1 ends
  for (const div of parsed.divisions) {
    const divMatches = matches.filter(
      (m) => m.venueId && m.sportId === div.sport.sportId && m.gender === div.gender
    );
    const roundNumbers = [...new Set(divMatches.map((m) => m.round))].sort((a, b) => a - b);
    for (let i = 1; i < roundNumbers.length; i++) {
      const prevRound = roundNumbers[i - 1];
      const currRound = roundNumbers[i];
      const prevMatches = byDivisionRound.get(`${div.key}:${prevRound}`) ?? [];
      const currMatches = byDivisionRound.get(`${div.key}:${currRound}`) ?? [];
      const maxPrevEnd = Math.max(...prevMatches.map((m) => absMin(m.day, m.end)));
      const earliestCurr = currMatches.reduce((best, m) =>
        absMin(m.day, m.start) < absMin(best.day, best.start) ? m : best
      );
      if (absMin(earliestCurr.day, earliestCurr.start) < maxPrevEnd) {
        const offendingPrev = prevMatches.find((m) => absMin(m.day, m.end) === maxPrevEnd)!;
        violations.push({
          rule: "ROUND_ORDER",
          ids: [offendingPrev.id, earliestCurr.id],
          message: `${earliestCurr.id} (Round ${currRound + 1}) starts before ${offendingPrev.id} (Round ${prevRound + 1}) finishes.`,
        });
      }
    }
  }

  for (const m of matches) {
    if (!m.venueId) continue;
    const div = divMap.get(`${m.sportId}:${m.gender}`);
    if (!div) continue;

    if (m.end - m.start !== div.duration) {
      violations.push({
        rule: "DURATION",
        ids: [m.id],
        message: `${m.id} must last ${div.duration} minutes.`,
      });
    }

    const isFinal = !m.isExhibition && m.round >= 0 && m.round === m.rounds - 1;
    if (
      parsed.days >= 2 &&
      (
        (isFinal && m.day !== parsed.days) ||
        (parsed.days > 5 && !isFinal && m.day === parsed.days)
      )
    ) {
      violations.push({
        rule: "FINALS_DAY",
        ids: [m.id],
        message: isFinal
          ? `${m.id} final must be scheduled on Finals Day (Day ${parsed.days}).`
          : `${m.id} is not a final and cannot be on Finals Day (Day ${parsed.days}).`,
      });
    }

    const dayWin = parsed.dayWindows.get(m.day);
    if (!dayWin || m.start < dayWin.start || m.end > dayWin.end) {
      violations.push({
        rule: "DAY_WINDOW",
        ids: [m.id],
        message: `${m.id} is outside Day ${m.day} tournament hours (${formatClock(m.start)}-${formatClock(m.end)}).`,
      });
    }

    const intervals = div.dayIntervals.get(m.day) ?? [];
    if (!intervals.some((iv) => m.start >= iv.start && m.end <= iv.end)) {
      violations.push({
        rule: "SPORT_WINDOW",
        ids: [m.id],
        message: `${m.id} (${div.sport.name} ${m.gender}) is outside its playable hours or overlaps a blackout on Day ${m.day}.`,
      });
    }

    for (const f of m.feeders) {
      if ("match" in f) {
        const fm = byId.get(f.match);
        if (
          fm &&
          fm.venueId &&
          absMin(m.day, m.start) < absMin(fm.day, fm.end) + minRestFloor
        ) {
          violations.push({
            rule: "FEEDER_ORDER",
            ids: [fm.id, m.id],
            message: `${m.id} starts before ${fm.id} participant rests (${minRestFloor}m minimum).`,
          });
        }
      } else if ("group" in f) {
        for (const gm of groupMatches.get(f.group) ?? []) {
          if (
            gm.venueId &&
            absMin(m.day, m.start) < absMin(gm.day, gm.end) + minRestFloor
          ) {
            violations.push({
              rule: "FEEDER_ORDER",
              ids: [gm.id, m.id],
              message: `${m.id} starts before group match ${gm.id} completes with rest.`,
            });
          }
        }
      }
    }
  }

  const byVenue = new Map<string, Match[]>();
  for (const m of matches) {
    if (!m.venueId) continue;
    const list = byVenue.get(m.venueId) ?? [];
    list.push(m);
    byVenue.set(m.venueId, list);
  }
  for (const [venueId, list] of byVenue) {
    const sorted = [...list].sort(
      (a, b) => absMin(a.day, a.start) - absMin(b.day, b.start)
    );
    for (let i = 1; i < sorted.length; i++) {
      const prev = sorted[i - 1];
      const curr = sorted[i];
      const prevDiv = divMap.get(`${prev.sportId}:${prev.gender}`);
      const currDiv = divMap.get(`${curr.sportId}:${curr.gender}`);
      const buf = Math.max(prevDiv?.buffer ?? 5, currDiv?.buffer ?? 5);
      if (absMin(curr.day, curr.start) < absMin(prev.day, prev.end) + buf) {
        violations.push({
          rule: "VENUE_OVERLAP",
          ids: [prev.id, curr.id],
          message: `Venue ${venueId} double-booked between ${prev.id} and ${curr.id}.`,
        });
      }
    }
  }

  const byTeam = new Map<string, Match[]>();
  const byClass = new Map<string, Match[]>();
  for (const m of matches) {
    if (!m.venueId) continue;
    for (const teamId of [m.home, m.away]) {
      if (!teamId) continue;
      const list = byTeam.get(teamId) ?? [];
      list.push(m);
      byTeam.set(teamId, list);
      const classId = teamId.replace(/-[mf]$/, "");
      const classList = byClass.get(classId) ?? [];
      classList.push(m);
      byClass.set(classId, classList);
    }
  }
  for (const [teamId, list] of byTeam) {
    const sorted = [...list].sort(
      (a, b) => absMin(a.day, a.start) - absMin(b.day, b.start)
    );
    for (let i = 1; i < sorted.length; i++) {
      const prev = sorted[i - 1];
      const curr = sorted[i];
      const gap = absMin(curr.day, curr.start) - absMin(prev.day, prev.end);
      if (gap < 0) {
        violations.push({
          rule: "TEAM_OVERLAP",
          ids: [prev.id, curr.id],
          message: `Team ${teamId} has overlapping matches ${prev.id} and ${curr.id}.`,
        });
      } else if (gap < minRestFloor) {
        violations.push({
          rule: "TEAM_REST",
          ids: [prev.id, curr.id],
          message: `Team ${teamId} has only ${gap}m rest between ${prev.id} and ${curr.id} (min ${minRestFloor}m).`,
        });
      }
    }
  }

  if (tournament.days === 7) {
    for (const [classId, list] of byClass) {
      const sorted = [...list].sort(
      (a, b) => absMin(a.day, a.start) - absMin(b.day, b.start)
    );
    for (let i = 1; i < sorted.length; i++) {
      const prev = sorted[i - 1];
      const curr = sorted[i];
      const gap = absMin(curr.day, curr.start) - absMin(prev.day, prev.end);
      if (gap < minRestFloor) {
        violations.push({
          rule: "CLASS_REST",
          ids: [prev.id, curr.id],
          message: `Class ${classId} has only ${gap}m between ${prev.id} and ${curr.id} (min ${minRestFloor}m).`,
        });
      }
      }
    }
  }

  return violations;
}

function solveGenderSchedule2(
  parsed: ParsedSchedule2Input,
  tournament: Tournament,
  gender: Gender,
  seed?: number,
  fixedMatches: Match[] = []
): Schedule2GenerationResult {
  const prelimDays = parsed.prelimEndDay;
  const exhibitionMatch =
    gender === "male"
      ? buildCricketMaleExhibitionMatch(tournament, fixedMatches.filter((m) => m.gender === gender))
      : null;
  const effectiveFixedMatches = exhibitionMatch
    ? [...fixedMatches, exhibitionMatch]
    : fixedMatches;

  const formats = chooseMaxFunFormats(parsed);
  const maxStepDowns = parsed.divisions.length * 6 + 1;
  let lastError = "";

  for (let step = 0; step <= maxStepDowns; step++) {
    // The seven-day gala gets more placement attempts before reducing a format.
    // Other tournament lengths retain the existing fast probe behavior.
    let best: PlacementAttemptResult | null = null;
    let lastFailedDivKey: string | undefined;
    // Greedy placement is seed-sensitive when many sports share classes or
    // narrow venue windows. Explore enough independent draws before reducing
    // a division's format, including on non-seven-day events.
    const maxAttempts = 16;
    const minAttemptsBeforeStepDown = 16;

    for (let attempt = 0; attempt < maxAttempts; attempt++) {
      if (attempt >= minAttemptsBeforeStepDown && !best) break;
      const currentSeed =
        seed !== undefined
          ? (seed + attempt * 104729 + step * 7919) % 2147483647
          : Math.floor(Math.random() * 2147483647);

      const attemptRes = runPlacementAttempt(
        parsed,
        formats,
        currentSeed,
        effectiveFixedMatches
      );
      if (!attemptRes.success) {
        lastError = attemptRes.error ?? lastError;
        lastFailedDivKey = attemptRes.failedDivisionKey ?? lastFailedDivKey;
        continue;
      }

      const violations = validateSchedule2(attemptRes.matches, tournament);
      if (violations.length > 0) {
        lastError = violations[0].message;
        continue;
      }

      if (!best || attemptRes.score < best.score) {
        best = attemptRes;
      }
      if (attemptRes.score === 0) break;
    }

    if (best) {
      const outputMatches = exhibitionMatch
        ? [exhibitionMatch, ...best.matches].sort(
          (a, b) => a.day - b.day || a.start - b.start || a.id.localeCompare(b.id)
        )
        : best.matches;
      const divisionSummaries: Schedule2DivisionSummary[] = parsed.divisions.map((div) => {
        const divMatches = outputMatches.filter(
          (m) => m.sportId === div.sport.sportId && m.gender === div.gender
        );
        return {
          sportId: div.sport.sportId,
          sportName: div.sport.name,
          gender: div.gender,
          teamCount: div.teamIds.length,
          format: formats.get(div.key)!,
          matchCount: divMatches.length,
          preliminaryCapacity: div.prelimCapacity,
        };
      });

      return {
        success: true,
        matches: outputMatches,
        summary: {
          days: parsed.days,
          preliminaryDays: parsed.prelimEndDay,
          totalMatches: outputMatches.length,
          targetRestMinutes: DEFAULT_TARGET_REST,
          minAchievedRestMinutes: best.minRest,
          openingCoverageRatio:
            best.totalOpeningCount > 0
              ? best.earlyOpeningCount / best.totalOpeningCount
              : 1,
          openingClassesInEarlyWindow: best.earlyOpeningCount,
          totalOpeningClassSlots: best.totalOpeningCount,
          divisions: divisionSummaries,
        },
        violations: [],
      };
    }

    // Step down 3+/4+ round leagues first before dropping any division from 2 prelim rounds (qual_2_top8) to 1 round
    let steppedDown = false;
    const candidates = [...parsed.divisions].sort((a, b) => {
      const aFmt = formats.get(a.key)!;
      const bFmt = formats.get(b.key)!;
      const aExtraRounds = aFmt === "qual_4_top8" || aFmt === "qual_3_top8" ? 0 : 1;
      const bExtraRounds = bFmt === "qual_4_top8" || bFmt === "qual_3_top8" ? 0 : 1;
      if (aExtraRounds !== bExtraRounds) return aExtraRounds - bExtraRounds;
      const aFailed = a.key === lastFailedDivKey ? 1 : 0;
      const bFailed = b.key === lastFailedDivKey ? 1 : 0;
      if (parsed.days === 7 && aFailed !== bFailed) return aFailed - bFailed;
      if (parsed.days !== 7 && aFailed !== bFailed) return bFailed - aFailed;
      const aCount = getDivisionFormatSpec(a, aFmt).totalMatches;
      const bCount = getDivisionFormatSpec(b, bFmt).totalMatches;
      if (bCount !== aCount) return bCount - aCount;
      return a.prelimCapacity - b.prelimCapacity;
    });
    for (const div of candidates) {
      const fmt = formats.get(div.key)!;
      const ladder = getDivisionFormatLadder(div, prelimDays, parsed.days);
      const idx = ladder.indexOf(fmt);
      if (idx !== -1 && idx < ladder.length - 1) {
        formats.set(div.key, ladder[idx + 1]);
        steppedDown = true;
        break;
      }
    }
    if (!steppedDown) break;
  }

  return {
    success: false,
    matches: [],
    error:
      lastError ||
      `Could not fit all ${gender} matches within the configured tournament days, sport hours, venues, and ~45-minute rest rules.`,
  };
}

export function generateSchedule2(
  tournament: Tournament,
  seed?: number,
  fixedMatches: Match[] = []
): Schedule2GenerationResult {
  const parsed = parseSchedule2Input(tournament);
  if (parsed.errors.length > 0) {
    return { success: false, matches: [], error: parsed.errors.join(" ") };
  }

  const prelimDays = parsed.prelimEndDay;
  for (const div of parsed.divisions) {
    const ladder = getDivisionFormatLadder(div, prelimDays, parsed.days);
    const minFormat = ladder[ladder.length - 1];
    const minSpec = getDivisionFormatSpec(div, minFormat);
    const minPrelimRounds = Math.max(0, minSpec.totalRounds - 1);
    if (div.prelimCapacity < minSpec.prelimMatches || div.totalAdaptiveSeqRoundCapacity < minPrelimRounds) {
      return {
        success: false,
        matches: [],
        error:
          `${div.sport.name} (${div.gender}) has ${div.teamIds.length} teams, requiring at least ` +
          `${minSpec.prelimMatches} preliminary matches across ${minPrelimRounds} round(s), ` +
          `but only ${div.prelimCapacity} match slot(s) and ${div.totalAdaptiveSeqRoundCapacity} round window(s) ` +
          `are available before Finals Day (Day ${parsed.days}). Increase tournament days, extend daily hours, add a venue, or reduce teams.`,
      };
    }
  }

  if (parsed.days === 7) {
    // Seven-day DCS gala: optimize men and women together so shared courts,
    // tables, and class-level rest are visible to one placement pass.
    const maleSeed =
      seed !== undefined ? (seed + 131071) % 2147483647 : undefined;
    return solveGenderSchedule2(parsed, tournament, "male", maleSeed, fixedMatches);
  }

  // Preserve the established gender-by-gender flow for other tournament
  // lengths; the global seven-day constraints are specific to this gala plan.
  const allMatches: Match[] = [];
  const allDivisions: Schedule2DivisionSummary[] = [];
  let minRest: number | null = null;
  let earlyOpeningCount = 0;
  let totalOpeningCount = 0;

  for (const gender of ["female", "male"] as const) {
    const genderDivs = parsed.divisions.filter((division) => division.gender === gender);
    if (genderDivs.length === 0) continue;
    const genderParsed: ParsedSchedule2Input = { ...parsed, divisions: genderDivs };
    const genderSeed =
      seed !== undefined
        ? (seed + (gender === "male" ? 131071 : 0)) % 2147483647
        : undefined;
    const result = solveGenderSchedule2(
      genderParsed,
      tournament,
      gender,
      genderSeed,
      [...fixedMatches, ...allMatches]
    );
    if (!result.success || !result.summary) return result;
    allMatches.push(...result.matches);
    allDivisions.push(...result.summary.divisions);
    if (result.summary.minAchievedRestMinutes !== null) {
      minRest = minRest === null
        ? result.summary.minAchievedRestMinutes
        : Math.min(minRest, result.summary.minAchievedRestMinutes);
    }
    earlyOpeningCount += result.summary.openingClassesInEarlyWindow;
    totalOpeningCount += result.summary.totalOpeningClassSlots;
  }

  allMatches.sort((a, b) => a.day - b.day || a.start - b.start || a.id.localeCompare(b.id));
  return {
    success: true,
    matches: allMatches,
    summary: {
      days: parsed.days,
      preliminaryDays: parsed.prelimEndDay,
      totalMatches: allMatches.length,
      targetRestMinutes: DEFAULT_TARGET_REST,
      minAchievedRestMinutes: minRest,
      openingCoverageRatio: totalOpeningCount > 0 ? earlyOpeningCount / totalOpeningCount : 1,
      openingClassesInEarlyWindow: earlyOpeningCount,
      totalOpeningClassSlots: totalOpeningCount,
      divisions: allDivisions,
    },
    violations: [],
  };
}
