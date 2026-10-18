import { z } from "zod";
import classesJson from "@/data/classes.json";
import teamsJson from "@/data/teams.json";
import sportsJson from "@/data/sports.json";
import venuesJson from "@/data/venues.json";
import settingsJson from "@/data/settings.json";
import scheduleJson from "@/data/schedule.generated.json";
import squadsJson from "@/data/squads.json";
import championsJson from "@/data/champions.json";
import announcementsJson from "@/data/announcements.json";
import committeeJson from "@/data/committee.json";
import galleryJson from "@/data/gallery.json";

import {
  SchoolClassSchema,
  TeamSchema,
  SportSchema,
  VenueSchema,
  SettingsSchema,
  MatchSchema,
  SquadSchema,
} from "./schemas";

import type {
  SchoolClass,
  Team,
  Sport,
  Venue,
  Settings,
  Match,
  Squad,
} from "./types";

function validateData<T extends z.ZodTypeAny>(
  schema: T,
  data: unknown,
  sourceName: string
): z.infer<T> {
  const result = schema.safeParse(data);
  if (!result.success) {
    const errorDetails = result.error.errors
      .map((err) => `${err.path.join(".")}: ${err.message}`)
      .join("; ");
    throw new Error(`Data validation failed for [${sourceName}]: ${errorDetails}`);
  }
  return result.data;
}

export function getClasses(): SchoolClass[] {
  return validateData(z.array(SchoolClassSchema), classesJson, "classes.json");
}

export function getTeams(): Team[] {
  return validateData(z.array(TeamSchema), teamsJson, "teams.json");
}

export function getSports(): Sport[] {
  return validateData(z.array(SportSchema), sportsJson, "sports.json");
}

export function getVenues(): Venue[] {
  return validateData(z.array(VenueSchema), venuesJson, "venues.json");
}

export function getSettings(): Settings {
  return validateData(SettingsSchema, settingsJson, "settings.json");
}

export function getMatches(): Match[] {
  return validateData(z.array(MatchSchema), scheduleJson.matches, "schedule.generated.json");
}

export function getSquads(): Squad[] {
  const squads = validateData(z.array(SquadSchema), squadsJson, "squads.json");
  return squads.filter((squad) => {
    if (squad._sample) return false;
    const values = [
      squad.captain,
      squad.viceCaptain ?? "",
      squad.manager ?? "",
      ...squad.players.flatMap((player) => [player.name, player.rollNo]),
    ];
    return !values.some((value) => /\[(?:player|roll\s*no\.?)/i.test(value));
  });
}

export function getSquad(teamId: string, sportId: string): Squad | null {
  const all = getSquads();
  return all.find((s) => s.teamId === teamId && s.sportId === sportId) || null;
}

export function validateAllData(): { valid: boolean; summary: Record<string, number> } {
  const classes = getClasses();
  const teams = getTeams();
  const sports = getSports();
  const venues = getVenues();
  const settings = getSettings();
  const matches = getMatches();
  const squads = getSquads();
  return {
    valid: true,
    summary: {
      classes: classes.length,
      teams: teams.length,
      sports: sports.length,
      venues: venues.length,
      matches: matches.length,
      squads: squads.length,
      champions: championsJson.length,
      announcements: announcementsJson.length,
      committee: committeeJson.length,
      gallery: galleryJson.length,
      days: settings.days,
    },
  };
}
