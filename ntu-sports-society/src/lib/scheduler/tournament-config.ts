import type { Settings, Sport, Tournament } from "../types";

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
  const tournamentClassIds = new Set(classes);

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
      const selectedClassIds = sport.classIds?.[gender];
      if (enabled && selectedClassIds && selectedClassIds.length < 2) {
        errors.push(`${sport.name} needs at least two selected ${gender} classes.`);
      }
      if (selectedClassIds && new Set(selectedClassIds).size !== selectedClassIds.length) {
        errors.push(`${sport.name} ${gender} class selection contains duplicates.`);
      }
      if (selectedClassIds?.some((classId) => !tournamentClassIds.has(classId))) {
        errors.push(`${sport.name} ${gender} classes must be selected from this tournament's class pool.`);
      }
    }
    // Per-sport daily time windows (starting and closing times)
    const sportTimings = sport.dayTimings && sport.dayTimings.length > 0
      ? sport.dayTimings
      : timings;

    const sportDayWindows = timings.map((tournTiming) => {
      const match = sportTimings.find((st) => st.day === tournTiming.day);
      if (match) {
        if (
          !Number.isInteger(match.startMinutes) ||
          !Number.isInteger(match.endMinutes) ||
          match.startMinutes < 0 ||
          match.endMinutes > 1440 ||
          match.startMinutes >= match.endMinutes
        ) {
          errors.push(`${sport.name} must have valid starting and closing times on Day ${match.day}.`);
        }
        return {
          day: match.day,
          start: match.startMinutes,
          end: match.endMinutes,
        };
      }
      return {
        day: tournTiming.day,
        start: tournTiming.startMinutes,
        end: tournTiming.endMinutes,
      };
    });

    return {
      id: sport.sportId,
      name: sport.name,
      minutes: sport.matchDurationMinutes,
      buffer: sport.bufferMinutes,
      venues: sport.venues,
      startDay: [1, 1, 1, 1, 1],
      enabled: { male: sport.maleEnabled, female: sport.femaleEnabled },
      dayWindows: sportDayWindows,
    };
  });

  const dayWindows = timings.map((timing) => ({
    day: timing.day,
    start: timing.startMinutes,
    end: timing.endMinutes,
  }));
  const startValues = dayWindows.map((window) => window.start);
  const endValues = dayWindows.map((window) => window.end);

  const sportWindowsMap: Record<string, Array<{ day: number; start: number; end: number }>> = {};
  for (const s of sports) {
    if (s.dayWindows) {
      sportWindowsMap[s.id] = s.dayWindows;
    }
  }

  const settings: Settings = {
    dayStart: startValues.length > 0 ? Math.min(...startValues) : 0,
    dayEnd: Math.max(...endValues, 0),
    days: Number.isInteger(days) && days > 0 ? days : 0,
    dayWindows,
    sportDayWindows: sportWindowsMap,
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
