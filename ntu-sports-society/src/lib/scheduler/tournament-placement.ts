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
  const rounds = Math.ceil(Math.log2(tournament.classes.length));
  const roundOffset = 5 - rounds;
  const sports = configuredSports.map((sport) => {
    if (sport.startDay && sport.startDay.length === 5 && rounds === 5) {
      const adjusted = [...sport.startDay] as Sport["startDay"];
      if (finalDay > 5) adjusted[4] = finalDay;
      return { ...sport, startDay: adjusted };
    }
    const startDay: Sport["startDay"] = [1, 1, 1, 1, 1];
    for (let round = 0; round < rounds; round += 1) {
      const tupleIndex = roundOffset + round;
      if (tupleIndex >= 0 && tupleIndex < startDay.length) {
        startDay[tupleIndex] = round === rounds - 1
          ? finalDay
          : rounds <= 2
            ? 1
            : 1 + Math.round((round / (rounds - 2)) * (finalDay - 2));
      }
    }
    return { ...sport, startDay };
  });

  const latestDayByMatch = new Map(
    matches.map((match) => [
      match.id,
      match.round === match.rounds - 1 ? finalDay : finalDay - 1,
    ])
  );
  const schedule = new Schedule(sports, matches, settings);
  schedule.placeAll(sports.map((sport) => sport.id), latestDayByMatch);

  const violations = validateSchedule(schedule.matches, sports, settings);
  return { matches: schedule.matches, violations };
}
