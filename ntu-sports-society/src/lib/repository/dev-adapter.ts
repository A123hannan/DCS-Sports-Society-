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
import {
  getClasses,
  getMatches,
  getSettings,
  getSports,
  getSquads,
  getTeams,
  getVenues,
} from "../data";
import { Schedule } from "../scheduler/plan";
import { resolveMatchSlot } from "../scheduler/resolve";
import { validateSchedule, type Violation } from "../scheduler/validate";

export class DevTournamentRepository implements TournamentRepository {
  private classes: SchoolClass[];
  private teams: Team[];
  private sports: Sport[];
  private venues: Venue[];
  private settings: Settings;
  private matches: Match[];
  private squads: Squad[];
  private placementLogs: PlacementLogEntry[];
  private schedule: Schedule;

  constructor() {
    this.classes = getClasses();
    this.teams = getTeams();
    this.sports = getSports();
    this.venues = getVenues();
    this.settings = getSettings();
    this.matches = getMatches();
    this.squads = getSquads();
    this.placementLogs = [];

    this.schedule = new Schedule(
      this.sports,
      this.matches.map((m) => ({ ...m })),
      this.settings
    );
  }

  async getClasses(): Promise<SchoolClass[]> {
    return [...this.classes];
  }

  async getTeams(): Promise<Team[]> {
    return [...this.teams];
  }

  async getSports(): Promise<Sport[]> {
    return [...this.sports];
  }

  async getVenues(): Promise<Venue[]> {
    return [...this.venues];
  }

  async getSettings(): Promise<Settings> {
    return { ...this.settings };
  }

  async updateSettings(newSettings: Partial<Settings>): Promise<Settings> {
    this.settings = { ...this.settings, ...newSettings };
    this.schedule.config = this.settings;
    return { ...this.settings };
  }

  async getMatches(): Promise<Match[]> {
    return [...this.schedule.matches];
  }

  async getMatch(id: string): Promise<Match | null> {
    const m = this.schedule.byId.get(id);
    return m ? { ...m } : null;
  }

  async getSquads(): Promise<Squad[]> {
    return [...this.squads];
  }

  async getSquad(teamId: string, sportId: string): Promise<Squad | null> {
    const s = this.squads.find(
      (sq) => sq.teamId === teamId && sq.sportId === sportId
    );
    return s ? { ...s } : null;
  }

  async updateSquad(
    teamId: string,
    sportId: string,
    updated: Squad
  ): Promise<Squad> {
    const idx = this.squads.findIndex(
      (sq) => sq.teamId === teamId && sq.sportId === sportId
    );
    if (idx >= 0) {
      this.squads[idx] = updated;
    } else {
      this.squads.push(updated);
    }
    return updated;
  }

  async getPlacementLogs(): Promise<PlacementLogEntry[]> {
    return [...this.placementLogs];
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
    const match = this.schedule.byId.get(matchId);
    if (!match) {
      throw new Error(`Match ${matchId} not found`);
    }

    match.status = "finished";
    match.winner = winner;
    if (score) {
      match.score = score;
    }

    let nextMatchPlaced: Match | null = null;
    let logEntry: PlacementLogEntry | null = null;

    // Check dependent match
    const dep = this.schedule.dependents.get(match.id);
    if (dep) {
      this.schedule.setTeam(dep.m, dep.side, winner);

      // If both teams are now known, dynamically place the match!
      if (dep.m.home && dep.m.away) {
        const res = resolveMatchSlot(this.schedule, dep.m.id);
        if (res) {
          nextMatchPlaced = res.match;
          logEntry = res.logEntry;
          this.placementLogs.unshift(logEntry);
        }
      }
    }

    const violations = validateSchedule(
      this.schedule.matches,
      this.sports,
      this.settings
    );

    return {
      match: { ...match },
      nextMatchPlaced: nextMatchPlaced ? { ...nextMatchPlaced } : null,
      logEntry,
      violations,
    };
  }

  async moveMatch(
    matchId: string,
    day: number,
    start: number,
    venueId: string
  ): Promise<{ match: Match; violations: Violation[] }> {
    const match = this.schedule.byId.get(matchId);
    if (!match) {
      throw new Error(`Match ${matchId} not found`);
    }

    const oldDay = match.day;
    const oldStart = match.start;
    this.schedule.setSlot(match, day, start, venueId);

    const violations = validateSchedule(
      this.schedule.matches,
      this.sports,
      this.settings
    );

    const log: PlacementLogEntry = {
      id: `manual-${Date.now()}`,
      matchId: match.id,
      sportId: match.sportId,
      gender: match.gender,
      roundName: match.roundName,
      teams: `${match.home || "TBD"} vs ${match.away || "TBD"}`,
      fromDay: oldDay,
      fromStart: oldStart,
      toDay: day,
      toStart: start,
      venueId,
      reason: "Manual admin schedule move",
      timestamp: new Date().toISOString(),
    };
    this.placementLogs.unshift(log);

    return {
      match: { ...match },
      violations,
    };
  }

  async validate(): Promise<Violation[]> {
    return validateSchedule(
      this.schedule.matches,
      this.sports,
      this.settings
    );
  }

  async resetToSeededData(): Promise<void> {
    this.classes = getClasses();
    this.teams = getTeams();
    this.sports = getSports();
    this.venues = getVenues();
    this.settings = getSettings();
    this.matches = getMatches();
    this.squads = getSquads();
    this.placementLogs = [];

    this.schedule = new Schedule(
      this.sports,
      this.matches.map((m) => ({ ...m })),
      this.settings
    );
  }
}

// Global in-memory singleton instance for dev server runtime
export const devRepository = new DevTournamentRepository();
