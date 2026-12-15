import { NextResponse } from "next/server";
import { loadPortalContentAsync } from "@/lib/content-store";
import { getAllEnrichedMatches, hydrateMatchStoreFromSupabase } from "@/lib/match-store";
import { getStoredMatchesAsync } from "@/lib/schedule-store";
import { getClassPoolAsync } from "@/lib/class-pool-store";
import { activateScheduledTournamentIfDue } from "@/lib/scheduled-tournament-launch";
import type { Match } from "@/lib/types";

export async function GET() {
  try {
    const launch = await activateScheduledTournamentIfDue();
    if (launch.error) {
      return NextResponse.json({ error: launch.error }, { status: 409 });
    }
    const tournament = (await loadPortalContentAsync()).tournament;

    let matches: Match[] = [];
    const classPoolPromise = getClassPoolAsync();

    if (tournament.status === "live") {
      const [, storedSchedule] = await Promise.all([
        hydrateMatchStoreFromSupabase(),
        getStoredMatchesAsync(),
      ]);
      const enrichedList = getAllEnrichedMatches(
        true,
        storedSchedule?.length ? storedSchedule : undefined
      );
      matches = enrichedList
        .map((m) => ({
          id: m.id,
          sportId: m.sportId,
          gender: m.gender,
          round: m.round,
          rounds: m.rounds,
          roundName: m.roundName,
          index: m.index,
          feeders: m.feeders,
          groupId: "groupId" in m ? (m as Match).groupId : undefined,
          home: typeof m.homeTeamId === "string" ? m.homeTeamId : null,
          away: typeof m.awayTeamId === "string" ? m.awayTeamId : null,
          venueId: m.venueId,
          day: m.day,
          start: m.startMinutes,
          end: m.endMinutes,
          status: m.status as Match["status"],
          score: m.score,
          winner: m.winner,
          provisional: m.provisional,
        }))
        .sort((a, b) => a.day - b.day || a.start - b.start || a.id.localeCompare(b.id));
    }
    // Include the live class pool so the schedule page filter dropdown is always in sync
    const classPool = (await classPoolPromise).map((c) => ({ id: c.id, name: c.name }));
    return NextResponse.json(
      {
        tournament: {
          id: tournament.id,
          name: tournament.name,
          status: tournament.status,
          days: tournament.status === "live" ? tournament.days : 0,
          startDate: tournament.startDate,
        },
        classes: classPool,
        matches,
      },
      { headers: { "Cache-Control": "no-store, max-age=0" } }
    );
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to load tournament schedule." },
      { status: 500 }
    );
  }
}
