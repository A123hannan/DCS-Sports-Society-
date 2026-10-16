import type { Gender, Match, Sport, Tournament } from "../types";
import { buildBracket, rng } from "./bracket";

export function buildTournamentDraw(
  tournament: Tournament,
  sports: Sport[],
  seed = 2026
): Match[] {
  const random = rng(seed);
  const matches: Match[] = [];

  for (const sport of sports) {
    const configuredSport = tournament.sports.find((entry) => entry.sportId === sport.id);
    if (!configuredSport) continue;

    const genders: Gender[] = [];
    if (configuredSport.maleEnabled) genders.push("male");
    if (configuredSport.femaleEnabled) genders.push("female");

    for (const gender of genders) {
      const teamIds = tournament.classes.map(
        (classId) => `${classId}-${gender === "male" ? "m" : "f"}`
      );
      matches.push(...buildBracket(sport, gender, teamIds, random));
    }
  }

  return matches;
}
