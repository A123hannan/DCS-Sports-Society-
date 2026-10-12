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
import type { TournamentRepository } from "./types";
import type { Violation } from "../scheduler/validate";
import { devRepository } from "./dev-adapter";

export class SupabaseTournamentRepository implements TournamentRepository {
  private supabaseUrl?: string;
  private supabaseKey?: string;

  constructor(url?: string, key?: string) {
    this.supabaseUrl = url;
    this.supabaseKey = key;
  }

  private isConfigured(): boolean {
    return Boolean(this.supabaseUrl && this.supabaseKey);
  }

  async getClasses(): Promise<SchoolClass[]> {
    if (!this.isConfigured()) return devRepository.getClasses();
    // Fallback to dev adapter when DB client not connected
    return devRepository.getClasses();
  }

  async getTeams(): Promise<Team[]> {
    if (!this.isConfigured()) return devRepository.getTeams();
    return devRepository.getTeams();
  }

  async getSports(): Promise<Sport[]> {
    if (!this.isConfigured()) return devRepository.getSports();
    return devRepository.getSports();
  }

  async getVenues(): Promise<Venue[]> {
    if (!this.isConfigured()) return devRepository.getVenues();
    return devRepository.getVenues();
  }

  async getSettings(): Promise<Settings> {
    if (!this.isConfigured()) return devRepository.getSettings();
    return devRepository.getSettings();
  }

  async updateSettings(settings: Partial<Settings>): Promise<Settings> {
    if (!this.isConfigured()) return devRepository.updateSettings(settings);
    return devRepository.updateSettings(settings);
  }

  async getMatches(): Promise<Match[]> {
    if (!this.isConfigured()) return devRepository.getMatches();
    return devRepository.getMatches();
  }

  async getMatch(id: string): Promise<Match | null> {
    if (!this.isConfigured()) return devRepository.getMatch(id);
    return devRepository.getMatch(id);
  }

  async getSquads(): Promise<Squad[]> {
    if (!this.isConfigured()) return devRepository.getSquads();
    return devRepository.getSquads();
  }

  async getSquad(teamId: string, sportId: string): Promise<Squad | null> {
    if (!this.isConfigured()) return devRepository.getSquad(teamId, sportId);
    return devRepository.getSquad(teamId, sportId);
  }

  async updateSquad(
    teamId: string,
    sportId: string,
    squad: Squad
  ): Promise<Squad> {
    if (!this.isConfigured()) return devRepository.updateSquad(teamId, sportId, squad);
    return devRepository.updateSquad(teamId, sportId, squad);
  }

  async getPlacementLogs(): Promise<PlacementLogEntry[]> {
    if (!this.isConfigured()) return devRepository.getPlacementLogs();
    return devRepository.getPlacementLogs();
  }

  async recordMatchResult(
    matchId: string,
    winner: string,
    score?: { home: number; away: number; note?: string }
  ): Promise<{
    match: Match;
    nextMatchPlaced: Match | null;
    logEntry: PlacementLogEntry | null;
    violations: Violation[];
  }> {
    if (!this.isConfigured()) {
      return devRepository.recordMatchResult(matchId, winner, score);
    }
    return devRepository.recordMatchResult(matchId, winner, score);
  }

  async moveMatch(
    matchId: string,
    day: number,
    start: number,
    venueId: string
  ): Promise<{ match: Match; violations: Violation[] }> {
    if (!this.isConfigured()) {
      return devRepository.moveMatch(matchId, day, start, venueId);
    }
    return devRepository.moveMatch(matchId, day, start, venueId);
  }

  async validate(): Promise<Violation[]> {
    return devRepository.validate();
  }

  async resetToSeededData(): Promise<void> {
    return devRepository.resetToSeededData();
  }
}
