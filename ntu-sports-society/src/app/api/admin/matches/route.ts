import { NextRequest, NextResponse } from "next/server";
import {
  getAllEnrichedMatches,
  loadStore,
  recordScheduleEdit,
  setMatchAssignment,
  editMatchFixture,
} from "@/lib/match-store";
import { fetchMatchesStoreFromSupabase } from "@/lib/supabase-store";
import {
  getScheduleFingerprint,
  getStoredMatchesAsync,
  getStoredMatchesRaw,
  isScheduleGenerated,
  saveStoredMatchesAsync,
} from "@/lib/schedule-store";
import { getTournamentById } from "@/lib/tournament-store";
import { loadPortalContent } from "@/lib/content-store";
import { buildTournamentScheduleConfig, swapBracketTeam, validateSchedule } from "@/lib/scheduler";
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
  startTime: z.string().regex(/^(?:[01]?\d|2[0-3]):[0-5]\d$/).optional(),
  endTime: z.string().regex(/^(?:[01]?\d|2[0-3]):[0-5]\d$/).optional(),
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

    const portalTournament = loadPortalContent().tournament;
    const fingerprint = getScheduleFingerprint(portalTournament);
    const currentTournament = getTournamentById(portalTournament.id);
    const currentMatches = getStoredMatchesRaw();
    const hasScheduleEdits =
      data.day !== undefined ||
      startMinutes !== undefined ||
      endMinutes !== undefined ||
      data.venueId !== undefined ||
      data.home !== undefined ||
      data.away !== undefined;

    if (hasScheduleEdits) {
      if (!currentTournament || !isScheduleGenerated(fingerprint)) {
        return NextResponse.json(
          { error: "Generate the current tournament schedule before editing fixtures." },
          { status: 409 }
        );
      }

      const { settings, sports, errors } = buildTournamentScheduleConfig(currentTournament);
      if (errors.length > 0) {
        return NextResponse.json({ error: errors.join(" ") }, { status: 409 });
      }

      let candidateMatches = currentMatches.map((match) => ({
        ...match,
        feeders: [...match.feeders] as typeof match.feeders,
      }));
      const auditDetails: string[] = [];
      const currentMatch = candidateMatches.find((match) => match.id === data.matchId);
      if (!currentMatch) {
        return NextResponse.json({ error: "Match not found in the generated schedule." }, { status: 404 });
      }

      const homeChanged = data.home !== undefined && data.home !== currentMatch.home;
      const awayChanged = data.away !== undefined && data.away !== currentMatch.away;
      if (homeChanged && awayChanged) {
        return NextResponse.json(
          { error: "Change one team at a time so its opponent can be exchanged safely." },
          { status: 400 }
        );
      }
      if (homeChanged || awayChanged) {
        const side = homeChanged ? "home" : "away";
        const previousTeamId = currentMatch[side];
        const replacementTeamId = (homeChanged ? data.home : data.away) ?? "";
        const swap = swapBracketTeam(
          candidateMatches,
          data.matchId,
          side,
          replacementTeamId
        );
        if (!swap.success) {
          return NextResponse.json({ error: swap.error }, { status: 400 });
        }
        candidateMatches = swap.matches;
        auditDetails.push(
          `Exchanged ${previousTeamId} with ${replacementTeamId} in ${swap.affectedMatchId}.`
        );
      }

      const match = candidateMatches.find((entry) => entry.id === data.matchId)!;
      const sport = sports.find((entry) => entry.id === match.sportId);
      if (!sport) {
        return NextResponse.json({ error: "The match sport is not configured." }, { status: 409 });
      }
      const nextStart = startMinutes ?? match.start;
      const nextEnd = endMinutes ?? (startMinutes === undefined ? match.end : nextStart + sport.minutes);
      if (nextEnd - nextStart !== sport.minutes) {
        return NextResponse.json(
          { error: `${sport.name} fixtures must last exactly ${sport.minutes} minutes.` },
          { status: 400 }
        );
      }

      const nextVenueId = data.venueId ?? match.venueId;
      if (!sport.venues[match.gender].some((venue) => venue.id === nextVenueId)) {
        return NextResponse.json(
          { error: "Choose a venue configured for this sport and division." },
          { status: 400 }
        );
      }

      const matchIndex = candidateMatches.findIndex((entry) => entry.id === data.matchId);
      if (data.day !== undefined && data.day !== match.day) {
        auditDetails.push(`Moved from Day ${match.day} to Day ${data.day}.`);
      }
      if (nextStart !== match.start) {
        auditDetails.push(`Changed start time from ${match.start} to ${nextStart} minutes.`);
      }
      if (nextVenueId !== match.venueId) {
        auditDetails.push(`Changed venue from ${match.venueId} to ${nextVenueId}.`);
      }
      candidateMatches[matchIndex] = {
        ...candidateMatches[matchIndex],
        day: data.day ?? match.day,
        start: nextStart,
        end: nextEnd,
        venueId: nextVenueId,
      };

      const violations = validateSchedule(candidateMatches, sports, settings);
      if (violations.length > 0) {
        return NextResponse.json(
          {
            error: `The edit would make the schedule invalid: ${violations
              .slice(0, 5)
              .map((violation) => violation.message)
              .join(" ")}`,
            violations,
          },
          { status: 409 }
        );
      }

      await saveStoredMatchesAsync(candidateMatches, fingerprint);
      if (auditDetails.length > 0) {
        recordScheduleEdit(data.matchId, auditDetails.join(" "));
      }
    }

    const updated = editMatchFixture(data.matchId, {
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
