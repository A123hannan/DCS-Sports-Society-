import type { TournamentSport } from "./types";

function parseDate(dateValue: string): Date | null {
  const date = new Date(`${dateValue}T00:00:00.000Z`);
  if (Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== dateValue) {
    return null;
  }
  return date;
}

export function getTournamentEventDatesInRange(startDate: string, endDate: string): string[] {
  const date = parseDate(startDate);
  const end = parseDate(endDate);
  if (!date || !end || date > end) return [];
  const eventDates: string[] = [];
  while (date <= end) {
    const weekday = date.getUTCDay();
    if (weekday !== 0 && weekday !== 6) {
      eventDates.push(date.toISOString().slice(0, 10));
    }
    date.setUTCDate(date.getUTCDate() + 1);
  }
  return eventDates;
}

export function getTournamentEventDates(startDate: string, days: number): string[] {
  if (!Number.isInteger(days) || days < 1) return [];

  const date = parseDate(startDate);
  if (!date) return [];

  const eventDates: string[] = [];
  while (eventDates.length < days) {
    const weekday = date.getUTCDay();
    if (weekday !== 0 && weekday !== 6) {
      eventDates.push(date.toISOString().slice(0, 10));
    }
    date.setUTCDate(date.getUTCDate() + 1);
  }
  return eventDates;
}

export function formatTournamentEventDate(date: string): string {
  const parsedDate = parseDate(date);
  if (!parsedDate) return "";

  return new Intl.DateTimeFormat("en-US", {
    weekday: "short",
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  }).format(parsedDate);
}

/**
 * Resizes a per-day timing array to match `days`, preserving existing days and
 * extending new days from the final configured day's window.
 */
export function resizeDayTimingList<T extends { day: number }>(
  timings: T[] | undefined,
  days: number
): T[] | undefined {
  if (!timings?.length || days < 1) return timings;
  return Array.from({ length: days }, (_, index) => {
    const day = index + 1;
    const existing =
      timings.find((timing) => timing.day === day) ??
      timings[timings.length - 1];
    return { ...existing, day };
  });
}

function rebalanceSplitDayAssignments(
  assignments: TournamentSport["genderDayAssignments"],
  targetDays: number,
  maleTeams: number,
  femaleTeams: number,
  previousDays?: number
): { male: number[]; female: number[] } {
  const prelimDays = Math.max(1, targetDays - 1);
  if (prelimDays <= 1) {
    return {
      male: targetDays >= 2 ? [1, targetDays] : [1],
      female: targetDays >= 2 ? [1, targetDays] : [1],
    };
  }
  if (prelimDays === 3 && maleTeams >= 16 && femaleTeams >= 16) {
    return {
      male: [1, 3, targetDays],
      female: [2, 3, targetDays],
    };
  }

  const prevFinalCutoff = previousDays !== undefined ? Math.min(previousDays, targetDays) : targetDays;
  const keepValidPrelim = (days?: number[]) =>
    [...new Set((days ?? []).filter((d) => d >= 1 && d <= prelimDays && (previousDays === undefined || d < prevFinalCutoff)))].sort(
      (a, b) => a - b
    );

  const prevMale = keepValidPrelim(assignments?.male);
  const prevFemale = keepValidPrelim(assignments?.female);
  const daysChanged = previousDays !== undefined && previousDays !== targetDays;

  const totalTeams = Math.max(1, maleTeams + femaleTeams);
  const idealFemale = Math.max(
    1,
    Math.min(prelimDays - 1, Math.round((prelimDays * Math.max(1, femaleTeams)) / totalTeams))
  );

  const covered = new Set([...prevMale, ...prevFemale]);
  const allPrelimCovered = Array.from({ length: prelimDays }, (_, i) => i + 1).every((d) =>
    covered.has(d)
  );
  const needsRebalance =
    prevFemale.length === 0 ||
    prevMale.length === 0 ||
    (daysChanged && (!allPrelimCovered || prevFemale.length !== idealFemale));

  if (!needsRebalance) {
    return {
      male: [...new Set([...prevMale, targetDays])].sort((a, b) => a - b),
      female: [...new Set([...prevFemale, targetDays])].sort((a, b) => a - b),
    };
  }

  const femaleSet = new Set<number>();
  const maleSet = new Set<number>();
  const prevFOnly = prevFemale.filter((d) => !prevMale.includes(d));
  const prevMOnly = prevMale.filter((d) => !prevFemale.includes(d));

  for (const d of prevFOnly) {
    if (femaleSet.size < idealFemale) femaleSet.add(d);
  }
  for (const d of prevMOnly) {
    if (maleSet.size < prelimDays - idealFemale && !femaleSet.has(d)) maleSet.add(d);
  }

  const unassigned: number[] = [];
  for (let d = 1; d <= prelimDays; d++) {
    if (!femaleSet.has(d) && !maleSet.has(d)) unassigned.push(d);
  }

  // Distribute remaining days so both genders are interleaved across the tournament
  for (const d of unassigned) {
    if (femaleSet.size < idealFemale && (d % 2 === 0 || maleSet.size >= prelimDays - idealFemale)) {
      femaleSet.add(d);
    } else if (maleSet.size < prelimDays - idealFemale) {
      maleSet.add(d);
    } else {
      femaleSet.add(d);
    }
  }

  // Guarantee at least one preliminary day per enabled gender
  if (femaleSet.size === 0) {
    const first = [...maleSet].sort((a, b) => a - b).pop() ?? 1;
    maleSet.delete(first);
    femaleSet.add(first);
  }
  if (maleSet.size === 0) {
    const first = [...femaleSet].sort((a, b) => a - b).pop() ?? 1;
    femaleSet.delete(first);
    maleSet.add(first);
  }

  return {
    male: [...maleSet, targetDays].sort((a, b) => a - b),
    female: [...femaleSet, targetDays].sort((a, b) => a - b),
  };
}

/**
 * Adapts a sport's daily timings and split-day gender assignments when tournament
 * days increase or decrease, or when a gender division is toggled.
 */
export function adaptSportScheduleForDays<
  T extends Pick<
    TournamentSport,
    | "maleEnabled"
    | "femaleEnabled"
    | "dayTimings"
    | "genderScheduleMode"
    | "genderDayTimings"
    | "genderDayAssignments"
    | "classIds"
  >
>(sport: T, targetDays: number, previousDays?: number, defaultClassCount = 10): T {
  const safeDays = Math.max(1, targetDays);
  const bothGendersEnabled = sport.maleEnabled && sport.femaleEnabled;
  const nextMode =
    sport.genderScheduleMode === "split_days" && !bothGendersEnabled
      ? "time_blocks"
      : sport.genderScheduleMode;

  const maleTeams = sport.classIds?.male?.length ?? defaultClassCount;
  const femaleTeams = sport.classIds?.female?.length ?? defaultClassCount;

  return {
    ...sport,
    genderScheduleMode: nextMode,
    dayTimings: resizeDayTimingList(sport.dayTimings, safeDays),
    genderDayTimings: sport.genderDayTimings
      ? {
          ...(sport.genderDayTimings.male
            ? { male: resizeDayTimingList(sport.genderDayTimings.male, safeDays) }
            : {}),
          ...(sport.genderDayTimings.female
            ? { female: resizeDayTimingList(sport.genderDayTimings.female, safeDays) }
            : {}),
        }
      : undefined,
    genderDayAssignments:
      nextMode === "split_days"
        ? rebalanceSplitDayAssignments(
            sport.genderDayAssignments,
            safeDays,
            maleTeams,
            femaleTeams,
            previousDays
          )
        : sport.genderDayAssignments,
  };
}
