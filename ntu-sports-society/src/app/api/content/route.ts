import { NextResponse } from "next/server";
import { loadPortalContent } from "@/lib/content-store";
import { getAllEnrichedMatches } from "@/lib/match-store";

export async function GET() {
  try {
    const content = loadPortalContent();
    const enrichedMatches = getAllEnrichedMatches(true);
    const isLive = content.tournament.status === "live";
    const liveMatches = isLive
      ? enrichedMatches.filter((m) => m.status === "live")
      : [];
    const nextMatch = enrichedMatches.find(
      (m) => m.status === "scheduled" && m.venueId
    ) || null;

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
