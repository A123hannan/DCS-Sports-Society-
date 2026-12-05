import type { Match, Settings, Sport, Tournament } from "../types";
import { Schedule } from "./plan";
import { validateSchedule } from "./validate";

export interface TournamentPlacement {
  matches: Match[];
  violations: ReturnType<typeof validateSchedule>;
}

export function getLatestDayByMatch(
  tournament: Tournament,
  matches: Match[]
): Map<string, number> {
  const finalDay = tournament.days;
  const lastPreliminaryRound = Math.max(
    0,
    ...matches.map((match) => match.rounds - 2)
  );
  const lastPreliminaryDay = finalDay - 1;
  const firstRoundDeadline = Math.max(1, finalDay - (finalDay >= 5 ? 3 : 2));
  const secondRoundDeadline = Math.max(1, finalDay - (finalDay < 5 ? 1 : 2));

  return new Map(
    matches.map((match) => {
      const isFinal = match.round === match.rounds - 1;
      let targetMaxDay = finalDay;
      if (!isFinal) {
        const isRacketSport =
          match.sportId === "badminton" || match.sportId === "tabletennis";
        if (isRacketSport) {
          const lastRoundBeforeFinal = match.rounds - 2;
          targetMaxDay = Math.min(
            lastPreliminaryDay,
            Math.max(1, finalDay - (lastRoundBeforeFinal - match.round) - 1)
          );
        } else if (finalDay < 6) {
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
}

export function getFirstRoundDailyTargets(
  matches: Match[],
  latestDayByMatch: Map<string, number>
): Map<string, number> {
  const firstRoundsBySport = new Map<string, { count: number; latestDay: number }>();
  for (const match of matches) {
    if (match.round !== 0 || match.round === match.rounds - 1) continue;
    const summary = firstRoundsBySport.get(match.sportId) ?? { count: 0, latestDay: 1 };
    summary.count++;
    summary.latestDay = Math.max(summary.latestDay, latestDayByMatch.get(match.id) ?? 1);
    firstRoundsBySport.set(match.sportId, summary);
  }

  return new Map(
    [...firstRoundsBySport].map(([sportId, summary]) => [
      sportId,
      Math.max(1, Math.min(5, Math.floor(summary.count / summary.latestDay))),
    ])
  );
}

export function placeTournamentMatches(
  tournament: Tournament,
  matches: Match[],
  configuredSports: Sport[],
  settings: Settings
): TournamentPlacement {
  const latestDayByMatch = getLatestDayByMatch(tournament, matches);
  const firstRoundTargets = getFirstRoundDailyTargets(matches, latestDayByMatch);

  // Pass sports through without overriding startDay — the new placeAll handles
  // round sequencing directly by tracking the max day of each completed round.
  const schedule = new Schedule(configuredSports, matches, settings);
  schedule.placeAll(
    configuredSports.map((sport) => sport.id),
    latestDayByMatch,
    firstRoundTargets
  );

  const violations = validateSchedule(schedule.matches, configuredSports, settings);
  const sortedMatches = [...schedule.matches].sort(
    (a, b) => a.day - b.day || a.start - b.start || a.id.localeCompare(b.id)
  );
  return { matches: sortedMatches, violations };
}
