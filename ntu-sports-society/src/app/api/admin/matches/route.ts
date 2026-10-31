import { NextRequest, NextResponse } from "next/server";
import { getAllEnrichedMatches, loadStore, setMatchAssignment, editMatchFixture } from "@/lib/match-store";
import { fetchMatchesStoreFromSupabase } from "@/lib/supabase-store";
import { getStoredMatchesAsync, getStoredMatchesRaw } from "@/lib/schedule-store";
import { z } from "zod";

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

const MatchEditSchema = z.object({
  matchId: z.string().trim().min(1),
  day: z.number().int().positive().optional(),
  start: z.number().int().min(0).max(1440).optional(),
  end: z.number().int().min(0).max(1440).optional(),
  startTime: z.string().optional(),
  endTime: z.string().optional(),
  venueId: z.string().optional(),
  home: z.string().nullable().optional(),
  away: z.string().nullable().optional(),
  status: z.enum(["scheduled", "live", "finished", "postponed"]).optional(),
  winner: z.string().nullable().optional(),
  score: z
    .object({
      home: z.number().int().min(0),
      away: z.number().int().min(0),
      note: z.string().optional(),
    })
    .optional(),
});

export async function PUT(req: NextRequest) {
  try {
    const body: unknown = await req.json();
    const parsed = MatchEditSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues.map((i) => i.message).join(" ") },
        { status: 400 }
      );
    }
    const data = parsed.data;
    let startMinutes = data.start;
    let endMinutes = data.end;
    if (data.startTime && /^\d{1,2}:\d{2}$/.test(data.startTime)) {
      const [h, m] = data.startTime.split(":").map(Number);
      startMinutes = h * 60 + m;
    }
    if (data.endTime && /^\d{1,2}:\d{2}$/.test(data.endTime)) {
      const [h, m] = data.endTime.split(":").map(Number);
      endMinutes = h * 60 + m;
    }

    const updated = editMatchFixture(data.matchId, {
      day: data.day,
      start: startMinutes,
      end: endMinutes,
      venueId: data.venueId,
      home: data.home,
      away: data.away,
      status: data.status,
      winner: data.winner,
      score: data.score,
    });

    if (!updated) {
      return NextResponse.json({ error: "Match not found" }, { status: 404 });
    }

    return NextResponse.json({ ok: true, match: updated });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to update match" },
      { status: 500 }
    );
  }
}

