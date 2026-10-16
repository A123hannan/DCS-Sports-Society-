import { NextResponse } from "next/server";
import { loadPortalContent } from "@/lib/content-store";
import { getStoredMatches } from "@/lib/schedule-store";
import { getAllEnrichedMatches } from "@/lib/match-store";

export async function GET() {
  try {
    const tournament = loadPortalContent().tournament;
    let matches: ReturnType<typeof getStoredMatches> = [];
    if (tournament.status === "live") {
      const storedMatches = getStoredMatches();
      const enrichedMatches = new Map(getAllEnrichedMatches(false, storedMatches).map((match) => [match.id, match]));
      matches = storedMatches.map((match) => {
        const enriched = enrichedMatches.get(match.id);
        return enriched
          ? {
              ...match,
              status: enriched.status,
              score: enriched.score,
              winner: enriched.winner,
            }
          : match;
      });
    }
    return NextResponse.json(
      {
        tournament: {
          id: tournament.id,
          name: tournament.name,
          status: tournament.status,
          days: tournament.status === "live" ? tournament.days : 0,
        },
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
