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
  seed?: number
): ScheduleGenerationResult {
  const { settings, sports, errors } = buildTournamentScheduleConfig(tournament);
  if (errors.length > 0) {
    return { success: false, matches: [], error: errors.join(" ") };
  }

  const maxAttempts = seed !== undefined ? 1 : 12;
  let lastError = "";
  let lastViolations: ReturnType<typeof placeTournamentMatches>["violations"] = [];

  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    const currentSeed = seed !== undefined ? seed : Math.floor(Math.random() * 2147483647);
    const matches = buildTournamentDraw(tournament, sports, currentSeed);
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
        lastError = `Generated schedule violates ${placement.violations.length} tournament rule(s).`;
        lastViolations = placement.violations;
        continue;
      }
      return { success: true, matches: placement.matches, violations: [] };
    } catch (error: unknown) {
      lastError = error instanceof Error
        ? `Could not fit the matches into the configured days, time windows, and venues: ${error.message}`
        : "Could not fit the matches into the configured days, time windows, and venues.";
    }
  }

  return {
    success: false,
    matches: [],
    error: lastError || "Failed to generate schedule",
    violations: lastViolations,
  };
}
