import type {
  Match,
  PlacementLogEntry,
  SchoolClass,
  Settings,
  Sport,
  Squad,
  Team,
  Venue,
} from "../types";
import type { Violation } from "../scheduler/validate";

export interface TournamentRepository {
  getClasses(): Promise<SchoolClass[]>;
  getTeams(): Promise<Team[]>;
  getSports(): Promise<Sport[]>;
  getVenues(): Promise<Venue[]>;
  getSettings(): Promise<Settings>;
  updateSettings(settings: Partial<Settings>): Promise<Settings>;
  getMatches(): Promise<Match[]>;
  getMatch(id: string): Promise<Match | null>;
  getSquads(): Promise<Squad[]>;
  getSquad(teamId: string, sportId: string): Promise<Squad | null>;
  updateSquad(teamId: string, sportId: string, squad: Squad): Promise<Squad>;
  getPlacementLogs(): Promise<PlacementLogEntry[]>;
  recordMatchResult(
    matchId: string,
    winner: string,
    score?: { home: number; away: number; note?: string }
  ): Promise<{
    match: Match;
    nextMatchPlaced: Match | null;
    logEntry: PlacementLogEntry | null;
    violations: Violation[];
  }>;
  moveMatch(
    matchId: string,
    day: number,
    start: number,
    venueId: string
  ): Promise<{
    match: Match;
    violations: Violation[];
  }>;
  validate(): Promise<Violation[]>;
  resetToSeededData(): Promise<void>;
}
