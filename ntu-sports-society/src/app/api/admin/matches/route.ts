import { NextRequest, NextResponse } from "next/server";
import {
  getAllEnrichedMatches,
  hydrateMatchStoreFromSupabase,
  isMatchLocked,
  recordScheduleEditAsync,
  editMatchFixtureAsync,
} from "@/lib/match-store";
import {
  getScheduleFingerprint,
  getStoredMatchesAsync,
  getStoredMatchesRaw,
  getStoredScheduleStrategy,
  isScheduleGenerated,
  saveStoredMatchesAsync,
} from "@/lib/schedule-store";
import { getAllTournamentsAsync, getTournamentById } from "@/lib/tournament-store";
import { loadPortalContentAsync, PersistenceUnavailableError } from "@/lib/content-store";
import {
  buildTournamentScheduleConfig,
  resolveSwappedFixtureConflicts,
  swapBracketTeam,
  validateSchedule,
  validateSchedule2,
} from "@/lib/scheduler";
import { validateSchedule3 } from "@/lib/scheduler/schedule3";
import { getScorerIdentityAsync } from "@/lib/auth/scorer-authorization";
import { hasValidAdminSession } from "@/lib/admin-session";
import { z } from "zod";

// Hydrate the in-memory match store from Supabase then return enriched matches.
// This is critical for the scorer panel: if the server restarted after an
// assignment was saved, the local JSON / in-memory cache may be stale.
async function getHydratedMatches(forceIncludeAll: boolean, forceRefresh = false) {
  // 1. Pull latest schedule from Supabase or local raw file
  let scheduleMatches = await getStoredMatchesAsync(forceRefresh);
  if (!scheduleMatches || scheduleMatches.length === 0) {
    scheduleMatches = getStoredMatchesRaw();
  }

  await hydrateMatchStoreFromSupabase(forceRefresh);

  return getAllEnrichedMatches(forceIncludeAll, scheduleMatches.length > 0 ? scheduleMatches : undefined);
}

export async function GET(req: NextRequest) {
  try {
    const showAll = req.nextUrl.searchParams.get("all") === "true";
    if (showAll) {
      const identity = await getScorerIdentityAsync(req);
      if (!identity) {
        return NextResponse.json({ error: "Scorer or administrator access required." }, { status: 401 });
      }
      const portalContent = await loadPortalContentAsync(true);
      const tournamentStatus = portalContent.tournament.status;
      if (identity.role !== "admin" && tournamentStatus !== "live") {
        return NextResponse.json({ matches: [], tournamentStatus });
      }
      const matches = await getHydratedMatches(true, true);
      const visibleMatches = identity.role === "admin"
        ? matches
        : matches
          .filter((match) =>
            identity.role === "head"
              ? match.sportId === identity.sportId
              : match.assignment?.umpireEmail?.toLowerCase().trim() === identity.email
          )
          .map(({ assignment, ...match }) => ({
            ...match,
            assignment: assignment
              ? {
                ...assignment,
                umpireEmail:
                  identity.role === "scorer" &&
                    assignment.umpireEmail?.toLowerCase().trim() === identity.email
                    ? assignment.umpireEmail
                    : "",
              }
              : null,
          }));
      return NextResponse.json({ matches: visibleMatches, tournamentStatus });
    }

    const portalContent = await loadPortalContentAsync();
    if (portalContent.tournament.status !== "live") {
      return NextResponse.json({ matches: [] });
    }
    const matches = await getHydratedMatches(false);
    const visibleMatches = matches.map(({ assignment, ...match }) => ({
      ...match,
      assignment: assignment
        ? { umpireName: assignment.umpireName, task: assignment.task }
        : null,
    }));
    return NextResponse.json({ matches: visibleMatches });
  } catch (err) {
    console.error("Admin matches GET failed:", err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to load matches" },
      { status: 500, headers: { "Cache-Control": "no-store" } }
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
    if (!hasValidAdminSession(req)) {
      return NextResponse.json({ error: "Administrator access required." }, { status: 401 });
    }
    await hydrateMatchStoreFromSupabase(true);
    const body: unknown = await req.json();
    const parsed = MatchEditSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues.map((i) => i.message).join(" ") },
        { status: 400 }
      );
    }
    const data = parsed.data;
    const storedSchedule = await getStoredMatchesAsync(true);
    const currentMatches = storedSchedule?.length ? storedSchedule : getStoredMatchesRaw();
    const activeMatch = getAllEnrichedMatches(true, currentMatches).find((match) => match.id === data.matchId);
    if (!activeMatch) {
      return NextResponse.json({ error: "Match not found in the generated schedule." }, { status: 404 });
    }
    if (activeMatch.status === "live" || activeMatch.status === "finished" || isMatchLocked(data.matchId)) {
      return NextResponse.json(
        { error: "Fixture details are locked after a match starts. Score updates remain available in the scorer console." },
        { status: 409 }
      );
    }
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

    const portalTournament = (await loadPortalContentAsync()).tournament;
    await getAllTournamentsAsync();
    const fingerprint = getScheduleFingerprint(portalTournament);
    const currentTournament = getTournamentById(portalTournament.id);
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
      let swappedOpponentMatchId: string | null = null;
      if (homeChanged && awayChanged) {
        const isHostSwapOnSameFixture =
          data.home === currentMatch.away &&
          data.away === currentMatch.home &&
          currentMatch.status === "scheduled" &&
          !currentMatch.winner &&
          currentMatch.feeders.length === 2 &&
          currentMatch.feeders.every((feeder) => "team" in feeder);
        if (!isHostSwapOnSameFixture) {
          return NextResponse.json(
            { error: "Change one team at a time so its opponent can be exchanged safely." },
            { status: 400 }
          );
        }
        const matchIdx = candidateMatches.findIndex((entry) => entry.id === data.matchId);
        candidateMatches[matchIdx] = {
          ...candidateMatches[matchIdx],
          home: data.home ?? candidateMatches[matchIdx].home,
          away: data.away ?? candidateMatches[matchIdx].away,
          feeders: [
            candidateMatches[matchIdx].feeders[1],
            candidateMatches[matchIdx].feeders[0],
          ],
        };
        auditDetails.push(`Swapped host and opponent order in ${data.matchId}.`);
      } else if (homeChanged || awayChanged) {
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
        swappedOpponentMatchId = swap.affectedMatchId;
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

      const scheduleStrategy = getStoredScheduleStrategy();
      const findViolations = (matches: typeof candidateMatches) =>
        scheduleStrategy === "schedule2"
          ? validateSchedule2(matches, currentTournament)
          : scheduleStrategy === "schedule3"
            ? validateSchedule3(matches, currentTournament, currentTournament.sports).map((message) => ({
              rule: "TEAM_OVERLAP" as const,
              ids: [],
              message,
            }))
            : validateSchedule(matches, sports, settings);
      let violations = findViolations(candidateMatches);

      const hasExplicitSlotEdit =
        (data.day !== undefined && data.day !== currentMatch.day) ||
        (startMinutes !== undefined && startMinutes !== currentMatch.start) ||
        (endMinutes !== undefined && endMinutes !== currentMatch.end) ||
        (data.venueId !== undefined && data.venueId !== currentMatch.venueId);
      if (
        violations.length > 0 &&
        swappedOpponentMatchId
      ) {
        const resolved = resolveSwappedFixtureConflicts({
          matches: candidateMatches,
          primaryMatchId: data.matchId,
          secondaryMatchId: swappedOpponentMatchId,
          tournament: currentTournament,
          keepPrimarySlot: hasExplicitSlotEdit,
          isValid: (matchesToCheck) => findViolations(matchesToCheck).length === 0,
        });
        if (resolved) {
          candidateMatches = resolved.matches;
          violations = [];
          auditDetails.push(resolved.note);
        }
      }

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

      await saveStoredMatchesAsync(candidateMatches, fingerprint, scheduleStrategy);
      if (auditDetails.length > 0) {
        await recordScheduleEditAsync(data.matchId, auditDetails.join(" "));
      }
    }

    const updated = await editMatchFixtureAsync(data.matchId, {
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
      { status: err instanceof PersistenceUnavailableError ? 503 : 500 }
    );
  }
}
