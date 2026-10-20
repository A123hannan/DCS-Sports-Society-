import type { Settings, Sport, Tournament } from "../types";
import sportsData from "../../data/sports.json";

export interface TournamentScheduleConfig {
  settings: Settings;
  sports: Sport[];
  finalDay: number;
  errors: string[];
}

export function buildTournamentScheduleConfig(
  tournament: Tournament
): TournamentScheduleConfig {
  const errors: string[] = [];
  const days = tournament.days;
  const timings = [...tournament.dayTimings].sort((a, b) => a.day - b.day);

  if (!Number.isInteger(days) || days < 2) {
    errors.push("Configure at least 2 tournament days.");
  }
  if (timings.length !== days) {
    errors.push(`Configure one start and end time for each of the ${days} tournament days.`);
  }

  timings.forEach((timing, index) => {
    if (timing.day !== index + 1) {
      errors.push(`Tournament day numbers must be consecutive, starting at Day 1 (found Day ${timing.day}).`);
    }
    if (
      !Number.isInteger(timing.startMinutes) ||
      !Number.isInteger(timing.endMinutes) ||
      timing.startMinutes < 0 ||
      timing.endMinutes > 1440 ||
      timing.startMinutes >= timing.endMinutes
    ) {
      errors.push(`Day ${timing.day} must have a valid start and end time within the same day.`);
    }
  });

  const classes = tournament.classes;
  if (classes.length < 2) errors.push("Select at least two participating classes.");
  if (new Set(classes).size !== classes.length) errors.push("Participating classes must not contain duplicates.");
  if (tournament.sports.length === 0) errors.push("Enable at least one sport.");
  if (new Set(tournament.sports.map((sport) => sport.sportId)).size !== tournament.sports.length) {
    errors.push("Each sport can only be configured once.");
  }

  const sports: Sport[] = tournament.sports.map((sport) => {
    if (!Number.isInteger(sport.matchDurationMinutes) || sport.matchDurationMinutes < 1) {
      errors.push(`${sport.name} must have a match duration greater than zero.`);
    }
    if (!Number.isInteger(sport.bufferMinutes) || sport.bufferMinutes < 0) {
      errors.push(`${sport.name} must have a non-negative changeover time.`);
    }
    for (const gender of ["male", "female"] as const) {
      const enabled = gender === "male" ? sport.maleEnabled : sport.femaleEnabled;
      if (enabled && sport.venues[gender].length === 0) {
        errors.push(`${sport.name} is enabled for ${gender} teams but has no venue configured.`);
      }
    }
    const defaultSport = (sportsData as Sport[]).find((s) => s.id === sport.sportId);
    return {
      id: sport.sportId,
      name: sport.name,
      minutes: sport.matchDurationMinutes,
      buffer: sport.bufferMinutes,
      venues: sport.venues,
      startDay: defaultSport?.startDay ?? [1, 1, 1, 1, 1],
      enabled: { male: sport.maleEnabled, female: sport.femaleEnabled },
    };
  });

  const dayWindows = timings.map((timing) => ({
    day: timing.day,
    start: timing.startMinutes,
    end: timing.endMinutes,
  }));
  const startValues = dayWindows.map((window) => window.start);
  const endValues = dayWindows.map((window) => window.end);
  const settings: Settings = {
    dayStart: startValues.length > 0 ? Math.min(...startValues) : 0,
    dayEnd: Math.max(...endValues, 0),
    days: Number.isInteger(days) && days > 0 ? days : 0,
    dayWindows,
    minRest: tournament.restSameSport ?? 60,
    restSameSport: tournament.restSameSport ?? 60,
    crossRest: tournament.restCrossSport ?? 60,
    restCrossSport: tournament.restCrossSport ?? 60,
    blackouts: tournament.blackouts ?? [],
    step: 5,
    maxDay: days,
  };

  return { settings, sports, finalDay: days, errors };
}
