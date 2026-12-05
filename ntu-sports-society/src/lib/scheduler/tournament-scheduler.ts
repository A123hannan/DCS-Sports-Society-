import type { Match, Sport, Tournament } from "../types";
import { buildTournamentScheduleConfig } from "./tournament-config";
import { buildTournamentDraw } from "./tournament-draw";
import { Schedule } from "./plan";
import { validateSchedule } from "./validate";
import {
  getFirstRoundDailyTargets,
  getLatestDayByMatch,
  placeTournamentMatches,
} from "./tournament-placement";

const FIRST_ROUND_SHORTFALL_WEIGHT = 1_000_000_000;

export interface ScheduleGenerationResult {
  success: boolean;
  matches: Match[];
  error?: string;
  violations?: ReturnType<typeof placeTournamentMatches>["violations"];
}

function getDailyBalanceScore(
  matches: Match[],
  days: number,
  latestDayByMatch: Map<string, number>,
  firstRoundTargets: Map<string, number>
): number {
  const preliminaryDays = days - 1;
  const counts = Array.from({ length: preliminaryDays }, (_, index) =>
    matches.filter((match) => match.day === index + 1).length
  );
  const average = counts.reduce((total, count) => total + count, 0) / preliminaryDays;
  const range = Math.max(...counts) - Math.min(...counts);
  const variance = counts.reduce((total, count) => total + (count - average) ** 2, 0);

  const divisions = new Set(matches.map((match) => `${match.sportId}:${match.gender}`));
  let missingSportDays = 0;
  for (const division of divisions) {
    for (let day = 1; day <= preliminaryDays; day++) {
      if (!matches.some((match) => match.day === day && `${match.sportId}:${match.gender}` === division)) {
        missingSportDays++;
      }
    }
  }

  let firstRoundShortfall = 0;
  for (const [sportId, target] of firstRoundTargets) {
    const firstRoundMatches = matches.filter(
      (match) => match.sportId === sportId && match.round === 0 && match.round < match.rounds - 1
    );
    const latestDay = Math.max(
      1,
      ...firstRoundMatches.map((match) => latestDayByMatch.get(match.id) ?? 1)
    );
    for (let day = 1; day <= latestDay; day++) {
      const count = firstRoundMatches.filter((match) => match.day === day).length;
      firstRoundShortfall += Math.max(0, target - count);
    }
  }

  return firstRoundShortfall * FIRST_ROUND_SHORTFALL_WEIGHT +
    range * 1_000_000 +
    variance * 1_000 +
    missingSportDays;
}

export function generateTournamentSchedule(
  tournament: Tournament,
  seed?: number
): ScheduleGenerationResult {
  const { settings, sports, errors } = buildTournamentScheduleConfig(tournament);
  if (errors.length > 0) {
    return { success: false, matches: [], error: errors.join(" ") };
  }

  const maxAttempts = 16;
  let lastError = "";
  let lastViolations: ReturnType<typeof placeTournamentMatches>["violations"] = [];
  let bestMatches: Match[] | null = null;
  let bestBalanceScore = Infinity;

  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    const currentSeed = seed !== undefined
      ? (seed + attempt * 104729) % 2147483647
      : Math.floor(Math.random() * 2147483647);
    const matches = buildTournamentDraw(tournament, sports, currentSeed);
    if (matches.length === 0) {
      return {
        success: false,
        matches: [],
        error: "Enable at least one sport and one gender division with participating teams.",
      };
    }

    try {
      const latestDayByMatch = getLatestDayByMatch(tournament, matches);
      const firstRoundTargets = getFirstRoundDailyTargets(matches, latestDayByMatch);
      const placement = placeTournamentMatches(tournament, matches, sports, settings);
      if (placement.violations.length > 0) {
        lastError = `Generated schedule violates ${placement.violations.length} tournament rule(s).`;
        lastViolations = placement.violations;
        continue;
      }
      const balanceScore = getDailyBalanceScore(
        placement.matches,
        tournament.days,
        latestDayByMatch,
        firstRoundTargets
      );
      if (balanceScore < bestBalanceScore) {
        bestMatches = placement.matches;
        bestBalanceScore = balanceScore;
      }
      if (balanceScore === 0) break;
    } catch (error: unknown) {
      lastError = error instanceof Error
        ? `Could not fit the matches into the configured days, time windows, and venues: ${error.message}`
        : "Could not fit the matches into the configured days, time windows, and venues.";
    }
  }

  if (bestMatches) {
    return { success: true, matches: bestMatches, violations: [] };
  }

  return {
    success: false,
    matches: [],
    error: lastError || "Failed to generate schedule",
    violations: lastViolations,
  };
}

function getFlexibleMatchPriority(match: Match, sports: Sport[]): number {
  const sport = sports.find((item) => item.id === match.sportId);
  if (!sport) return Number.POSITIVE_INFINITY;
  const windows =
    sport.genderDayWindows?.[match.gender] ??
    sport.dayWindows ??
    [];
  const narrowestWindow = windows.length > 0
    ? Math.min(...windows.map((window) => window.end - window.start))
    : Number.POSITIVE_INFINITY;
  const venueCount = sport.venues[match.gender].length;

  return narrowestWindow * 100 + venueCount * 1000 - sport.minutes;
}

function getFlexibleDailyBalanceScore(matches: Match[], days: number): number {
  const counts = Array.from({ length: days - 1 }, (_, index) =>
    matches.filter((match) => match.day === index + 1).length
  );
  const average = counts.reduce((total, count) => total + count, 0) / counts.length;
  return counts.reduce((total, count) => total + (count - average) ** 2, 0);
}

export function generateFlexibleTournamentSchedule(
  tournament: Tournament,
  seed?: number
): ScheduleGenerationResult {
  const { settings, sports: configuredSports, errors } =
    buildTournamentScheduleConfig(tournament);
  if (errors.length > 0) {
    return { success: false, matches: [], error: errors.join(" ") };
  }

  const sports = configuredSports.map((sport) => ({
    ...sport,
    buffer: Math.max(sport.buffer, 20),
  }));
  const flexibleSettings = {
    ...settings,
    minRest: Math.max(settings.minRest ?? settings.restSameSport ?? 60, 60),
    restSameSport: Math.max(settings.restSameSport ?? settings.minRest ?? 60, 60),
    crossRest: Math.max(settings.crossRest ?? settings.restCrossSport ?? 60, 60),
    restCrossSport: Math.max(settings.restCrossSport ?? settings.crossRest ?? 60, 60),
  };
  const maxAttempts = 16;
  let lastError = "";
  let bestMatches: Match[] | null = null;
  let bestScore = Number.POSITIVE_INFINITY;

  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    const currentSeed = seed !== undefined
      ? (seed + attempt * 104729) % 2147483647
      : Math.floor(Math.random() * 2147483647);
    const matches = buildTournamentDraw(tournament, sports, currentSeed);
    if (matches.length === 0) {
      return {
        success: false,
        matches: [],
        error: "Enable at least one sport and one gender division with participating teams.",
      };
    }

    try {
      const schedule = new Schedule(sports, matches, flexibleSettings);
      const rounds = new Map<number, Match[]>();
      for (const match of matches) {
        const group = rounds.get(match.round) ?? [];
        group.push(match);
        rounds.set(match.round, group);
      }

      for (const round of [...rounds.keys()].sort((a, b) => a - b)) {
        const roundMatches = [...rounds.get(round)!].sort(
          (a, b) =>
            getFlexibleMatchPriority(a, sports) -
              getFlexibleMatchPriority(b, sports) ||
            a.sportId.localeCompare(b.sportId) ||
            a.gender.localeCompare(b.gender) ||
            a.index - b.index
        );

        for (const match of roundMatches) {
          const isFinal = match.round === match.rounds - 1;
          const latestDay = isFinal ? tournament.days : tournament.days - 1;
          const slot = schedule.findSlot(
            match,
            schedule.feederEnd(match),
            latestDay
          );
          if (!slot) {
            throw new Error(
              `Flexible placement could not fit ${match.sportId} ${match.roundName} ` +
                `match ${match.id} through Day ${latestDay}. Check the configured ` +
                `hours, venues, class selections, and rest requirements.`
            );
          }
          schedule.setSlot(match, slot.day, slot.start, slot.venueId);
        }
      }

      const violations = validateSchedule(schedule.matches, sports, flexibleSettings);
      if (violations.length > 0) {
        lastError = `Flexible placement produced ${violations.length} schedule rule violation(s).`;
        continue;
      }

      const sortedMatches = [...schedule.matches].sort(
        (a, b) => a.day - b.day || a.start - b.start || a.id.localeCompare(b.id)
      );
      const score = getFlexibleDailyBalanceScore(sortedMatches, tournament.days);
      if (score < bestScore) {
        bestMatches = sortedMatches;
        bestScore = score;
      }
      if (score === 0) break;
    } catch (error: unknown) {
      lastError = error instanceof Error
        ? error.message
        : "Flexible placement could not fit all matches within the configured constraints.";
    }
  }

  if (bestMatches) {
    return { success: true, matches: bestMatches, violations: [] };
  }
  return {
    success: false,
    matches: [],
    error: lastError || "Flexible placement could not fit all matches within the configured constraints.",
  };
}
