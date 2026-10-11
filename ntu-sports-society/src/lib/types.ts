export type Gender = "male" | "female";

export interface SchoolClass {
  id: string;
  program: "BSCS" | "SE" | "AI" | "CET";
  semester: 1 | 3 | 5 | 7;
  section: string;
  name: string;
}

export interface Team {
  id: string; // e.g. "bscs-3b-m"
  classId: string;
  gender: Gender;
  name: string;
}

export interface Venue {
  id: string;
  name: string;
}

export interface Sport {
  id: string;
  name: string;
  minutes: number;
  buffer: number;
  venues: Record<Gender, Venue[]>;
  startDay: [number, number, number, number, number];
  enabled?: Record<Gender, boolean>;
}

export type Feed = { team: string } | { match: string };

export interface Match {
  id: string;
  sportId: string;
  gender: Gender;
  round: number;
  rounds: number;
  roundName: string;
  index: number;
  feeders: [Feed, Feed];
  home: string | null;
  away: string | null;
  venueId: string;
  day: number;
  start: number; // minutes from midnight
  end: number;   // minutes from midnight
  provisional?: boolean;
  status: "scheduled" | "live" | "finished" | "postponed";
  score?: { home: number; away: number; note?: string };
  winner: string | null;
  planned?: { day: number; start: number; venueId: string };
}

export interface SquadPlayer {
  name: string;
  rollNo: string;
  position?: string;
}

export interface Squad {
  teamId: string;
  sportId: string;
  captain: string;
  viceCaptain?: string;
  manager?: string;
  players: SquadPlayer[];
  _sample?: boolean;
}

export interface ChampionRecord {
  year: number;
  sportId: string;
  gender: Gender;
  championClassId: string;
  runnerUpClassId?: string;
  _sample?: boolean;
}

export interface Announcement {
  id: string;
  title: string;
  date: string;
  summary: string;
}

export interface CommitteeMember {
  name: string;
  role: string;
  photo?: string;
}

export interface Blackout {
  day?: number;
  start: number | string;
  end: number | string;
  label: string;
}

export interface Settings {
  dayStart: number;
  dayEnd: number;
  days: number;
  reserveDays?: number;
  restSameSport?: number;
  restCrossSport?: number;
  minRest?: number;
  crossRest?: number;
  step?: number;
  seed?: number;
  maxDay?: number;
  blackouts: Blackout[];
}

export interface PlacementLogEntry {
  id: string;
  matchId: string;
  sportId: string;
  gender: Gender;
  roundName: string;
  teams: string;
  fromDay: number;
  fromStart: number;
  toDay: number;
  toStart: number;
  venueId: string;
  reason: string;
  timestamp: string;
}

export interface AuditLogEntry {
  id: string;
  action: string;
  actor: string;
  details: string;
  timestamp: string;
}

export type UserRole = "visitor" | "team_rep" | "scorer" | "admin" | "superadmin";

export interface UserProfile {
  id: string;
  email: string;
  name: string;
  role: UserRole;
  teamIds?: string[];
}
