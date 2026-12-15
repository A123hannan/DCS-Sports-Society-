import { NextResponse } from "next/server";
import { loadPortalContentAsync } from "@/lib/content-store";
import { getAllEnrichedMatches, hydrateMatchStoreFromSupabase } from "@/lib/match-store";
import { getStoredMatchesAsync } from "@/lib/schedule-store";

export async function GET() {
  try {
    const content = await loadPortalContentAsync();
    const isLive = content.tournament.status === "live";
    let enrichedMatches: ReturnType<typeof getAllEnrichedMatches> = [];
    if (isLive) {
      const [, storedSchedule] = await Promise.all([
        hydrateMatchStoreFromSupabase(),
        getStoredMatchesAsync(),
      ]);
      enrichedMatches = getAllEnrichedMatches(
        true,
        storedSchedule?.length ? storedSchedule : undefined
      );
    }
    const liveMatches = isLive
      ? enrichedMatches.filter((m) => m.status === "live")
      : [];
    const nextMatch = isLive
      ? enrichedMatches.find((m) => m.status === "scheduled" && m.venueId) || null
      : null;

    return NextResponse.json({
      ok: true,
      tournament:
        isLive
          ? content.tournament
          : {
            id: content.tournament.id,
            name: content.tournament.name,
            status: content.tournament.status,
          },
      rules: content.rules,
      announcements: content.announcements,
      committee: content.committee,
      contact: content.contact,
      gallery: content.gallery,
      champions: content.champions,
      liveMatches,
      nextMatch,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to load content" },
      { status: 500 }
    );
  }
}
