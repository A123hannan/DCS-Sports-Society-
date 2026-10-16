import type { Match, Tournament } from "../types";
import { buildTournamentScheduleConfig } from "./tournament-config";
import { buildTournamentDraw } from "./tournament-draw";
import { placeTournamentMatches } from "./tournament-placement";

export interface ScheduleGenerationResult {
  success: boolean;
  matches: Match[];
  error?: string;
  violations?: ReturnType<typeof placeTournamentMatches>["violations"];
}

export function generateTournamentSchedule(
  tournament: Tournament,
  seed = 2026
): ScheduleGenerationResult {
  const { settings, sports, errors } = buildTournamentScheduleConfig(tournament);
  if (errors.length > 0) {
    return { success: false, matches: [], error: errors.join(" ") };
  }

  const matches = buildTournamentDraw(tournament, sports, seed);
  if (matches.length === 0) {
    return {
      success: false,
      matches: [],
      error: "Enable at least one sport and one gender division with participating teams.",
    };
  }

  try {
    const placement = placeTournamentMatches(tournament, matches, sports, settings);
    if (placement.violations.length > 0) {
      return {
        success: false,
        matches: [],
        error: `Generated schedule violates ${placement.violations.length} tournament rule(s).`,
        violations: placement.violations,
      };
    }
    return { success: true, matches: placement.matches, violations: [] };
  } catch (error: unknown) {
    return {
      success: false,
      matches: [],
      error: error instanceof Error
        ? `Could not fit the matches into the configured days, time windows, and venues: ${error.message}`
        : "Could not fit the matches into the configured days, time windows, and venues.",
    };
  }
}
