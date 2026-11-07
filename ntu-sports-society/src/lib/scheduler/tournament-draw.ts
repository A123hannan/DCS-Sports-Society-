import type { Gender, Match, Sport, Tournament } from "../types";
import { buildBracket, rng } from "./bracket";

export function buildTournamentDraw(
  tournament: Tournament,
  sports: Sport[],
  seed?: number
): Match[] {
  const actualSeed = seed !== undefined ? seed : Math.floor(Math.random() * 2147483647);
  const random = rng(actualSeed);
  const matches: Match[] = [];

  for (const sport of sports) {
    const configuredSport = tournament.sports.find((entry) => entry.sportId === sport.id);
    if (!configuredSport) continue;

    const genders: Gender[] = [];
    if (configuredSport.maleEnabled) genders.push("male");
    if (configuredSport.femaleEnabled) genders.push("female");

    for (const gender of genders) {
      const selectedClassIds = configuredSport.classIds?.[gender] ?? tournament.classes;
      const teamIds = selectedClassIds.map(
        (classId) => `${classId}-${gender === "male" ? "m" : "f"}`
      );
      if (teamIds.length < 2) continue;
      matches.push(...buildBracket(sport, gender, teamIds, random));
    }
  }

  return matches;
}
