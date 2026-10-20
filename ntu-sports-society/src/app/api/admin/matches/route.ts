import { NextRequest, NextResponse } from "next/server";
import { getAllEnrichedMatches, loadStore, setMatchAssignment } from "@/lib/match-store";
import { fetchMatchesStoreFromSupabase } from "@/lib/supabase-store";
import { getStoredMatchesAsync, getStoredMatchesRaw } from "@/lib/schedule-store";

// Hydrate the in-memory match store from Supabase then return enriched matches.
// This is critical for the scorer panel: if the server restarted after an
// assignment was saved, the local JSON / in-memory cache may be stale.
async function getHydratedMatches(forceIncludeAll: boolean) {
  // 1. Pull latest schedule from Supabase or local raw file
  let scheduleMatches = await getStoredMatchesAsync();
  if (!scheduleMatches || scheduleMatches.length === 0) {
    scheduleMatches = getStoredMatchesRaw();
  }

  // 2. Pull latest match-store data (assignments / live states) from Supabase
  try {
    const remote = await fetchMatchesStoreFromSupabase();
    if (remote && remote.assignments) {
      const localStore = loadStore();
      for (const [matchId, assignment] of Object.entries(remote.assignments)) {
        const existing = localStore.assignments[matchId];
        // Only merge if remote is newer or existing doesn't exist
        const remoteIsNewer =
          !existing ||
          (assignment.updatedAt &&
            (!existing.updatedAt || new Date(assignment.updatedAt) >= new Date(existing.updatedAt)));

        if (remoteIsNewer) {
          setMatchAssignment(matchId, {
            umpireId: assignment.umpireId || existing?.umpireId || "custom",
            umpireName: assignment.umpireName || existing?.umpireName,
            umpireEmail: assignment.umpireEmail || existing?.umpireEmail || "",
            task: assignment.task || existing?.task,
            rules: assignment.rules || existing?.rules,
          });
        }
      }
    }
  } catch (err) {
    console.warn("Could not hydrate matches store from Supabase:", err);
  }

  return getAllEnrichedMatches(forceIncludeAll, scheduleMatches.length > 0 ? scheduleMatches : undefined);
}

export async function GET(req: NextRequest) {
  try {
    const showAll = req.nextUrl.searchParams.get("all") === "true";
    const matches = showAll
      ? await getHydratedMatches(true)
      : getAllEnrichedMatches(false);
    const visibleMatches = showAll
      ? matches
      : matches.map(({ assignment, ...match }) => ({
          ...match,
          assignment: assignment
            ? { umpireName: assignment.umpireName, task: assignment.task }
            : null,
        }));
    return NextResponse.json({ matches: visibleMatches });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to load matches" },
      { status: 500 }
    );
  }
}
