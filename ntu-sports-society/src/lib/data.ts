import { z } from "zod";
import classesJson from "@/data/classes.json";
import teamsJson from "@/data/teams.json";
import sportsJson from "@/data/sports.json";
import venuesJson from "@/data/venues.json";
import settingsJson from "@/data/settings.json";
import scheduleJson from "@/data/schedule.generated.json";
import championsJson from "@/data/champions.json";
import committeeJson from "@/data/committee.json";
import announcementsJson from "@/data/announcements.json";
import galleryJson from "@/data/gallery.json";
import squadsJson from "@/data/squads.json";

import {
  SchoolClassSchema,
  TeamSchema,
  SportSchema,
  VenueSchema,
  SettingsSchema,
  MatchSchema,
  SquadSchema,
  ChampionRecordSchema,
  AnnouncementSchema,
  CommitteeMemberSchema,
} from "./schemas";

import type {
  SchoolClass,
  Team,
  Sport,
  Venue,
  Settings,
  Match,
  Squad,
  ChampionRecord,
  Announcement,
  CommitteeMember,
} from "./types";

export interface TournamentRule {
  id: string;
  category: "General Rules" | "Sport Directives" | "Code of Conduct" | "Eligibility";
  sportId?: string;
  title: string;
  content: string;
  updatedAt?: string;
}

export interface ContactDetails {
  email: string;
  instagram: string;
  whatsapp: string;
  phone: string;
  office: string;
  timings: string;
  aboutDescription: string;
}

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
  return validateData(z.array(SquadSchema), squadsJson, "squads.json");
}

export function getSquad(teamId: string, sportId: string): Squad | null {
  const all = getSquads();
  return all.find((s) => s.teamId === teamId && s.sportId === sportId) || null;
}

export function getChampions(): ChampionRecord[] {
  return validateData(z.array(ChampionRecordSchema), championsJson, "champions.json");
}

export function getAnnouncements(): Announcement[] {
  return validateData(z.array(AnnouncementSchema), announcementsJson, "announcements.json");
}

export function getCommittee(): CommitteeMember[] {
  return validateData(z.array(CommitteeMemberSchema), committeeJson, "committee.json");
}

export function getGallery(): Array<{ id: string; label: string; sport: string; color: string }> {
  return galleryJson;
}

export function getPortalRules(): TournamentRule[] {
  return [];
}

export function getContactDetails(): ContactDetails {
  return {
    email: "sports.society@dcs.ntu.edu.pk",
    instagram: "@ntu_dcs_sports",
    whatsapp: "+92 300 8654321",
    phone: "+92 41 9230081 Ext. 142",
    office: "DCS Sports Society Desk, Room 204, Department of Computer Science, National Textile University, Faisalabad.",
    timings: "Monday – Friday: 9:00 AM – 5:00 PM",
    aboutDescription: "Run by students of the Department of Computer Science, National Textile University, Faisalabad.",
  };
}

export function validateAllData(): { valid: boolean; summary: Record<string, number> } {
  const classes = getClasses();
  const teams = getTeams();
  const sports = getSports();
  const venues = getVenues();
  const settings = getSettings();
  const matches = getMatches();
  const squads = getSquads();
  const champions = getChampions();
  const announcements = getAnnouncements();
  const committee = getCommittee();
  const gallery = getGallery();

  return {
    valid: true,
    summary: {
      classes: classes.length,
      teams: teams.length,
      sports: sports.length,
      venues: venues.length,
      matches: matches.length,
      squads: squads.length,
      champions: champions.length,
      announcements: announcements.length,
      committee: committee.length,
      gallery: gallery.length,
      days: settings.days,
    },
  };
}
