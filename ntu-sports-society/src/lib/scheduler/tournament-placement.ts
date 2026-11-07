import type { Match, Settings, Sport, Tournament } from "../types";
import { Schedule } from "./plan";
import { validateSchedule } from "./validate";

export interface TournamentPlacement {
  matches: Match[];
  violations: ReturnType<typeof validateSchedule>;
}

export function placeTournamentMatches(
  tournament: Tournament,
  matches: Match[],
  configuredSports: Sport[],
  settings: Settings
): TournamentPlacement {
  const finalDay = tournament.days;
  const lastPreliminaryRound = Math.max(
    0,
    ...matches.map((match) => match.rounds - 2)
  );
  const lastPreliminaryDay = finalDay - 1;
  const firstRoundDeadline = Math.max(1, finalDay - (finalDay >= 5 ? 3 : 2));
  const secondRoundDeadline = Math.max(1, finalDay - (finalDay < 5 ? 1 : 2));

  // Spread later bracket rounds across the remaining preliminary days so an
  // earlier round cannot consume the time needed by its feeders' next round.
  const latestDayByMatch = new Map(
    matches.map((match) => {
      const isFinal = match.round === match.rounds - 1;
      let targetMaxDay = finalDay;
      if (!isFinal) {
        if (finalDay < 6) {
          targetMaxDay = match.round === 0
            ? firstRoundDeadline
            : match.round === 1
              ? secondRoundDeadline
              : lastPreliminaryDay;
        } else {
          targetMaxDay = Math.min(
            lastPreliminaryDay,
            Math.max(1, finalDay - (lastPreliminaryRound - match.round))
          );
        }
      }
      return [match.id, targetMaxDay];
    })
  );

  // Pass sports through without overriding startDay — the new placeAll handles
  // round sequencing directly by tracking the max day of each completed round.
  const schedule = new Schedule(configuredSports, matches, settings);
  schedule.placeAll(configuredSports.map((sport) => sport.id), latestDayByMatch);

  const violations = validateSchedule(schedule.matches, configuredSports, settings);
  const sortedMatches = [...schedule.matches].sort(
    (a, b) => a.day - b.day || a.start - b.start || a.id.localeCompare(b.id)
  );
  return { matches: sortedMatches, violations };
}
