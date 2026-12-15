import { SupabaseClient } from "@supabase/supabase-js";
import { createFastSupabaseClient } from "../supabase-store";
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

function getClient(): SupabaseClient {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "";
  return createFastSupabaseClient(url, key);
}

export class SupabaseTournamentRepository implements TournamentRepository {
  private client: SupabaseClient;

  constructor() {
    this.client = getClient();
  }

  async getClasses(): Promise<SchoolClass[]> {
    const { data, error } = await this.client.from("classes").select("*").order("name");
    if (error || !data || data.length === 0) return devRepository.getClasses();
    return data as SchoolClass[];
  }

  async getTeams(): Promise<Team[]> {
    const { data, error } = await this.client.from("teams").select("*").order("name");
    if (error || !data || data.length === 0) return devRepository.getTeams();
    return data as Team[];
  }

  async getSports(): Promise<Sport[]> {
    const { data, error } = await this.client.from("sports").select("*").order("name");
    if (error || !data || data.length === 0) return devRepository.getSports();
    return data as Sport[];
  }

  async getVenues(): Promise<Venue[]> {
    const { data, error } = await this.client.from("venues").select("*").order("name");
    if (error || !data || data.length === 0) return devRepository.getVenues();
    return data as Venue[];
  }

  async getSettings(): Promise<Settings> {
    const { data, error } = await this.client.from("settings").select("*").limit(1).single();
    if (error || !data) return devRepository.getSettings();
    return data as Settings;
  }

  async updateSettings(settings: Partial<Settings>): Promise<Settings> {
    const { data, error } = await this.client
      .from("settings")
      .update({ ...settings, updated_at: new Date().toISOString() })
      .eq("id", 1)
      .select()
      .single();
    if (error || !data) return devRepository.updateSettings(settings);
    return data as Settings;
  }

  async getMatches(): Promise<Match[]> {
    const { data, error } = await this.client
      .from("matches")
      .select("*")
      .order("day")
      .order("start_time");
    if (error || !data || data.length === 0) return devRepository.getMatches();
    return data as Match[];
  }

  async getMatch(id: string): Promise<Match | null> {
    const { data, error } = await this.client
      .from("matches")
      .select("*")
      .eq("id", id)
      .single();
    if (error || !data) return devRepository.getMatch(id);
    return data as Match;
  }

  async getSquads(): Promise<Squad[]> {
    const { data, error } = await this.client.from("squads").select("*");
    if (error || !data || data.length === 0) return devRepository.getSquads();
    return data as Squad[];
  }

  async getSquad(teamId: string, sportId: string): Promise<Squad | null> {
    const { data, error } = await this.client
      .from("squads")
      .select("*")
      .eq("team_id", teamId)
      .eq("sport_id", sportId)
      .single();
    if (error || !data) return devRepository.getSquad(teamId, sportId);
    return data as Squad;
  }

  async updateSquad(teamId: string, sportId: string, squad: Squad): Promise<Squad> {
    const { data, error } = await this.client
      .from("squads")
      .upsert({
        team_id: teamId,
        sport_id: sportId,
        ...squad,
        updated_at: new Date().toISOString(),
      })
      .select()
      .single();
    if (error || !data) return devRepository.updateSquad(teamId, sportId, squad);
    return data as Squad;
  }

  async getPlacementLogs(): Promise<PlacementLogEntry[]> {
    const { data, error } = await this.client
      .from("placement_logs")
      .select("*")
      .order("created_at");
    if (error || !data) return devRepository.getPlacementLogs();
    return data as PlacementLogEntry[];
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
    const updatePayload: Record<string, unknown> = {
      winner_id: winner,
      status: "completed",
      updated_at: new Date().toISOString(),
    };
    if (score) {
      updatePayload.home_score = score.home;
      updatePayload.away_score = score.away;
      if (score.note) updatePayload.score_note = score.note;
    }

    const { data: updatedMatch, error } = await this.client
      .from("matches")
      .update(updatePayload)
      .eq("id", matchId)
      .select()
      .single();

    if (error || !updatedMatch) {
      return devRepository.recordMatchResult(matchId, winner, score);
    }

    // Delegate bracket placement logic to dev adapter
    const devResult = await devRepository.recordMatchResult(matchId, winner, score);
    return { ...devResult, match: updatedMatch as Match };
  }

  async moveMatch(
    matchId: string,
    day: number,
    start: number,
    venueId: string
  ): Promise<{ match: Match; violations: Violation[] }> {
    const { data: updatedMatch, error } = await this.client
      .from("matches")
      .update({
        day,
        start_time: start,
        venue_id: venueId,
        updated_at: new Date().toISOString(),
      })
      .eq("id", matchId)
      .select()
      .single();

    if (error || !updatedMatch) {
      return devRepository.moveMatch(matchId, day, start, venueId);
    }

    const devResult = await devRepository.moveMatch(matchId, day, start, venueId);
    return { match: updatedMatch as Match, violations: devResult.violations };
  }

  async validate(): Promise<Violation[]> {
    return devRepository.validate();
  }

  async resetToSeededData(): Promise<void> {
    return devRepository.resetToSeededData();
  }
}
