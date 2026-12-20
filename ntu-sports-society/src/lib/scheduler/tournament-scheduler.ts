import type { Match, Tournament } from "../types";
import { buildTournamentScheduleConfig } from "./tournament-config";
import { buildCricketMaleExhibitionMatch } from "./exhibition";
import { buildTournamentDraw } from "./tournament-draw";
import {
  getFirstRoundDailyTargets,
  getLatestDayByMatch,
  getPreliminaryDailyTargets,
  placeTournamentMatches,
} from "./tournament-placement";

const PRELIMINARY_DAILY_SHORTFALL_WEIGHT = 100_000;
const FIRST_ROUND_SHORTFALL_WEIGHT = 1_000_000_000;
const EARLY_BYE_ROUND_WEIGHT = 1_000_000;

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
  const preliminaryDays = days <= 5 ? days : days - 1;
  const counts = Array.from({ length: preliminaryDays }, (_, index) =>
    matches.filter((match) => match.day === index + 1).length
  );
  const average = counts.reduce((total, count) => total + count, 0) / preliminaryDays;
  const range = Math.max(...counts) - Math.min(...counts);
  const variance = counts.reduce((total, count) => total + (count - average) ** 2, 0);

  const divisions = new Set(matches.map((match) => `${match.sportId}:${match.gender}`));
  const preliminaryTargets = getPreliminaryDailyTargets(matches, preliminaryDays);
  let missingSportDays = 0;
  let preliminaryDailyShortfall = 0;
  for (const division of divisions) {
    const [sportId, gender] = division.split(":");
    const dailyTarget = preliminaryTargets.get(division) ?? 0;
    for (let day = 1; day <= preliminaryDays; day++) {
      const dailyMatches = matches.filter(
        (match) =>
          match.day === day &&
          match.sportId === sportId &&
          match.gender === gender &&
          match.round < match.rounds - 1
      );
      if (dailyMatches.length === 0) {
        missingSportDays++;
      }
      preliminaryDailyShortfall += Math.max(0, dailyTarget - dailyMatches.length);
    }
  }

  let firstRoundShortfall = 0;
  for (const [divisionId, target] of firstRoundTargets) {
    const [sportId, gender] = divisionId.split(":");
    const firstRoundMatches = matches.filter(
      (match) =>
        match.sportId === sportId &&
        match.gender === gender &&
        match.round === 0 &&
        match.round < match.rounds - 1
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

  const lateByeMatches = matches.filter(
    (match) =>
      match.round === 1 &&
      match.round < match.rounds - 1 &&
      match.feeders.some((feeder) => "team" in feeder) &&
      match.day > 3
  ).length;

  return preliminaryDailyShortfall * PRELIMINARY_DAILY_SHORTFALL_WEIGHT +
    firstRoundShortfall * FIRST_ROUND_SHORTFALL_WEIGHT +
    lateByeMatches * EARLY_BYE_ROUND_WEIGHT +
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

  const exhibitionMatch = buildCricketMaleExhibitionMatch(tournament);
  const reservedMatches = exhibitionMatch ? [exhibitionMatch] : [];
  const maxAttempts = 16;
  let lastError = "";
  let lastViolations: ReturnType<typeof placeTournamentMatches>["violations"] = [];
  let bestMatches: Match[] | null = null;
  let bestBalanceScore = Infinity;

  const baseRestSame = settings.restSameSport ?? 60;
  const restTiers: number[] = [
    baseRestSame,
    ...[45, 30, 15].filter((r) => r < baseRestSame),
  ];

  for (const restSame of restTiers) {
    const tierSettings =
      restSame === settings.restSameSport
        ? settings
        : {
            ...settings,
            restSameSport: restSame,
          };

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

      const canRelaxDeadlines =
        tournament.days < 6 ||
        tournament.sports.some(
          (s) => s.genderScheduleMode === "split_days" && s.maleEnabled && s.femaleEnabled
        );

      try {
        const latestDayByMatch = getLatestDayByMatch(tournament, matches, tierSettings.restSameSport);
        const firstRoundTargets = getFirstRoundDailyTargets(matches, latestDayByMatch);
        let placement: ReturnType<typeof placeTournamentMatches>;
        try {
          placement = placeTournamentMatches(tournament, matches, sports, tierSettings, {
            reservedMatches,
          });
        } catch (strictErr) {
          if (!canRelaxDeadlines) throw strictErr;
          const relaxedDraw = buildTournamentDraw(tournament, sports, currentSeed);
          placement = placeTournamentMatches(tournament, relaxedDraw, sports, tierSettings, {
            relaxDeadlines: true,
            reservedMatches,
          });
        }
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

    if (bestMatches) break;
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
