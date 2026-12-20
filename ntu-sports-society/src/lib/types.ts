export type Gender = "male" | "female";

export interface SchoolClass {
  id: string;
  program: "BSCS" | "SE" | "AI" | "CET" | "BSDA" | string;
  semester: number;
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
  dayWindows?: Array<{ day: number; start: number; end: number }>;
  genderDayWindows?: Partial<Record<Gender, Array<{ day: number; start: number; end: number }>>>;
}

export type Feed =
  | { team: string }
  | { match: string; outcome?: "winner" | "loser" }
  | { group: string; rank: number };

export interface Match {
  id: string;
  sportId: string;
  gender: Gender;
  round: number;
  rounds: number;
  roundName: string;
  index: number;
  feeders: [Feed, Feed];
  groupId?: string;
  home: string | null;
  away: string | null;
  venueId: string;
  day: number;
  start: number; // minutes from midnight
  end: number;   // minutes from midnight
  provisional?: boolean;
  isExhibition?: boolean;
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
  captainPhone?: string;
  viceCaptain?: string;
  viceCaptainPhone?: string;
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
  scoreSummary?: string;
  photoUrl?: string;
  _sample?: boolean;
}

export interface Announcement {
  id: string;
  title: string;
  date: string;
  summary: string;
}

export interface CommitteeMember {
  id: string;
  name: string;
  role: string;
  photo?: string;
  image?: string;
  department?: string;
  email?: string;
  phone?: string;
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
  dayWindows?: Array<{ day: number; start: number; end: number }>;
  sportDayWindows?: Record<string, Array<{ day: number; start: number; end: number }>>;
  reserveDays?: number;
  restSameSport?: number;
  restCrossSport?: number;
  minRest?: number;
  crossRest?: number;
  step?: number;
  seed?: number;
  maxDay?: number;
  blackouts: Blackout[];
  sportMinStartTime?: Record<string, number>;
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

export type UserRole = "visitor" | "class_rep" | "team_rep" | "scorer" | "head" | "admin" | "superadmin";

export interface StoredHead {
  id: string;
  name: string;
  sportId: string;
  designation: string;
  image: string;
  phone: string;
  contactEmail: string;
  email: string;
  password: string;
  createdAt: string;
}

export type PublicHead = Omit<StoredHead, "password" | "email">;

export interface UserProfile {
  id: string;
  email: string;
  name: string;
  role: UserRole;
  teamIds?: string[];
}

export interface DayTiming {
  day: number;            // 1-based (e.g. 1..5)
  startMinutes: number;   // e.g. 690 = 11:30 AM
  endMinutes: number;     // e.g. 980 = 4:20 PM
  label?: string;
}

export interface TournamentSport {
  sportId: string;
  name: string;
  maleEnabled: boolean;
  femaleEnabled: boolean;
  matchDurationMinutes: number;
  bufferMinutes: number;
  maxOvers?: number;       // cricket
  halvesMinutes?: number;  // football
  venues: { male: Venue[]; female: Venue[] };
  dayTimings?: DayTiming[];
  genderScheduleMode?: "time_blocks" | "split_days";
  genderDayTimings?: Partial<Record<Gender, DayTiming[]>>;
  genderDayAssignments?: Partial<Record<Gender, number[]>>;
  classIds?: { male?: string[]; female?: string[] };
  usePreliminaryGroups?: boolean;
  preliminaryGroups?: Partial<Record<Gender, string[][]>>;
}

export type TournamentStatus = "draft" | "registration" | "live" | "completed";

export interface Tournament {
  id: string;
  name: string;           // e.g. "DCS Sports Gala 2026"
  session: string;        // e.g. "Fall 2026"
  edition?: string;
  status: TournamentStatus;
  days: number;           // number of event days (default 5)
  startDate: string;      // ISO date string
  dayStartTime?: string;
  dayEndTime?: string;
  venue?: string;
  description?: string;
  dayTimings: DayTiming[];
  restSameSport?: number;
  restCrossSport?: number;
  blackouts?: Blackout[];
  sports: TournamentSport[];
  classes: string[];      // class IDs from pool
  announcementText?: string;
  endDate?: string;
  createdAt: string;
  updatedAt: string;
}

export interface ClassPoolEntry {
  id: string;           // e.g. "bscs-5a"
  program: "BSCS" | "SE" | "AI" | "CET" | string;
  semester: number;
  section: string;
  name: string;
  addedAt: string;
}

export interface ClassRep {
  id: string;
  name: string;
  email: string;
  password: string;
  classId: string;
  sportIds: string[];
  createdAt: string;
}
