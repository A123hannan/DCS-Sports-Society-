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
import classPoolJson from "@/data/class-pool-store.json";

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

let cachedClasses: SchoolClass[] | null = null;
let cachedTeams: Team[] | null = null;
let cachedSports: Sport[] | null = null;
let cachedVenues: Venue[] | null = null;
let cachedSettings: Settings | null = null;
let cachedMatches: Match[] | null = null;
let cachedSquads: Squad[] | null = null;

export function getClasses(): SchoolClass[] {
  if (cachedClasses) return [...cachedClasses];
  const list = validateData(z.array(SchoolClassSchema), classesJson, "classes.json");
  const existingIds = new Set(list.map((c) => c.id));
  try {
    const pool = classPoolJson as Array<{ id: string; program: string; semester: number; section: string; name: string }>;
    for (const c of pool) {
      if (!existingIds.has(c.id)) {
        list.push({
          id: c.id,
          program: c.program,
          semester: c.semester,
          section: c.section,
          name: c.name,
        });
        existingIds.add(c.id);
      }
    }
  } catch {
    // fallback
  }
  cachedClasses = list;
  return [...cachedClasses];
}

export function getTeams(): Team[] {
  if (cachedTeams) return [...cachedTeams];
  const teams = validateData(z.array(TeamSchema), teamsJson, "teams.json");
  const existingIds = new Set(teams.map((t) => t.id));
  try {
    const pool = classPoolJson as Array<{ id: string; name: string }>;
    for (const c of pool) {
      const maleId = `${c.id}-m`;
      const femaleId = `${c.id}-f`;
      if (!existingIds.has(maleId)) {
        teams.push({ id: maleId, classId: c.id, gender: "male", name: c.name });
        existingIds.add(maleId);
      }
      if (!existingIds.has(femaleId)) {
        teams.push({ id: femaleId, classId: c.id, gender: "female", name: c.name });
        existingIds.add(femaleId);
      }
    }
  } catch {
    // fallback
  }
  cachedTeams = teams;
  return [...cachedTeams];
}

export function getSports(): Sport[] {
  if (!cachedSports) {
    cachedSports = validateData(z.array(SportSchema), sportsJson, "sports.json");
  }
  return [...cachedSports];
}

export function getVenues(): Venue[] {
  if (!cachedVenues) {
    cachedVenues = validateData(z.array(VenueSchema), venuesJson, "venues.json");
  }
  return [...cachedVenues];
}

export function getSettings(): Settings {
  if (!cachedSettings) {
    cachedSettings = validateData(SettingsSchema, settingsJson, "settings.json");
  }
  return cachedSettings;
}

export function getMatches(): Match[] {
  if (!cachedMatches) {
    cachedMatches = validateData(z.array(MatchSchema), scheduleJson.matches, "schedule.generated.json");
  }
  return [...cachedMatches];
}

export function getSquads(): Squad[] {
  if (cachedSquads) return [...cachedSquads];
  const squads = validateData(z.array(SquadSchema), squadsJson, "squads.json");
  cachedSquads = squads.filter((squad) => {
    if (squad._sample) return false;
    const values = [
      squad.captain,
      squad.viceCaptain ?? "",
      squad.manager ?? "",
      ...squad.players.flatMap((player) => [player.name, player.rollNo]),
    ];
    return !values.some((value) => /\[(?:player|roll\s*no\.?)/i.test(value));
  });
  return [...cachedSquads];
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
