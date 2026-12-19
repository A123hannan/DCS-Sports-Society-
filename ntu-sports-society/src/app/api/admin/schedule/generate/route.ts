import { NextRequest, NextResponse } from "next/server";
import { getActiveTournament, getAllTournamentsAsync, getDefaultSportsConfig, getTournamentById } from "@/lib/tournament-store";
import { getClassPoolAsync } from "@/lib/class-pool-store";
import { loadPortalContentAsync, PersistenceUnavailableError } from "@/lib/content-store";
import {
  generateSchedule2,
  generateTournamentSchedule,
} from "@/lib/scheduler";
import { validateSchedule3 } from "@/lib/scheduler/schedule3";
import { getScheduleFingerprint, getStoredMatchesAsync, saveStoredMatchesAsync } from "@/lib/schedule-store";
import {
  hasAnyStartedMatch,
  hydrateMatchStoreFromSupabase,
  invalidateStoredScheduleAsync,
} from "@/lib/match-store";
import { hasValidAdminSession } from "@/lib/admin-session";
import type { DayTiming, Tournament } from "@/lib/types";
import { getCustomScheduleTemplatesAsync } from "@/lib/custom-schedule-store";

export async function POST(req: NextRequest) {
  try {
    if (!hasValidAdminSession(req)) {
      return NextResponse.json({ error: "Administrator access required." }, { status: 401 });
    }
    const body = await req.json().catch(() => ({}));
    const strategy = body.strategy ?? "schedule1";
    if (strategy !== "schedule1" && strategy !== "schedule2" && strategy !== "schedule3") {
      return NextResponse.json(
        { error: "Choose Schedule 1, Schedule 2, or Schedule 3 before generating the schedule." },
        { status: 400 }
      );
    }
    const tournamentId = body.tournamentId;

    const [, portalContent] = await Promise.all([
      getAllTournamentsAsync(),
      loadPortalContentAsync(true),
    ]);
    const storedTournament = tournamentId
      ? getTournamentById(tournamentId)
      : getActiveTournament();
    const config = portalContent.tournament;
    if (!storedTournament || storedTournament.id !== config.id) {
      return NextResponse.json(
        { error: "Make the tournament current before generating its schedule." },
        { status: 409 }
      );
    }
    await Promise.all([
      hydrateMatchStoreFromSupabase(true),
      getStoredMatchesAsync(true),
    ]);
    if (config.status === "live" && hasAnyStartedMatch(config.id)) {
      return NextResponse.json(
        { error: "The schedule cannot be regenerated after a match has started. Create a new tournament to replace it." },
        { status: 409 }
      );
    }
    // Always use the live class pool so newly added classes are included
    const classIds = (await getClassPoolAsync()).map((entry) => entry.id);
    const timeToMinutes = (time: string) => {
      const [hours, minutes] = time.split(":").map(Number);
      return hours * 60 + minutes;
    };
    const dayTimings: DayTiming[] = config.dayTimings.map((timing) => ({
      day: timing.day,
      startMinutes: timeToMinutes(timing.startTime),
      endMinutes: timeToMinutes(timing.endTime),
      label: timing.day === config.days
        ? `Day ${timing.day}${config.days <= 5 ? " (Final / Knockout Matches)" : " (Finals Day)"}`
        : `Day ${timing.day}`,
    }));
    const tournament: Tournament = {
      id: storedTournament?.id ?? config.id,
      name: storedTournament?.name ?? config.name,
      session: storedTournament?.session ?? config.session,
      status: storedTournament?.status ?? "draft",
      days: config.days,
      startDate: config.startDate,
      dayTimings,
      sports: storedTournament?.sports?.length ? storedTournament.sports : getDefaultSportsConfig(dayTimings),
      classes: classIds,
      announcementText: storedTournament?.announcementText ?? config.announcementNotice,
      createdAt: storedTournament?.createdAt ?? config.updatedAt,
      updatedAt: config.updatedAt,
    };

    if (!tournament.classes || tournament.classes.length < 2) {
      return NextResponse.json(
        { error: "Tournament must have at least 2 participating classes to generate a schedule." },
        { status: 400 }
      );
    }

    if (!tournament.sports || tournament.sports.length === 0) {
      return NextResponse.json(
        { error: "Tournament must have at least one sport configured." },
        { status: 400 }
      );
    }

    let result;
    if (strategy === "schedule3") {
      const templates = await getCustomScheduleTemplatesAsync();
      if (templates.length === 0) {
        return NextResponse.json(
          { error: "Upload at least one custom sport PDF before generating Schedule 3." },
          { status: 400 }
        );
      }
      const fixedKeys = new Set(templates.map((template) => `${template.sportId}:${template.gender}`));
      const remainingTournament: Tournament = {
        ...tournament,
        sports: tournament.sports.map((sport) => ({
          ...sport,
          maleEnabled: sport.maleEnabled && !fixedKeys.has(`${sport.sportId}:male`),
          femaleEnabled: sport.femaleEnabled && !fixedKeys.has(`${sport.sportId}:female`),
        })),
      };
      const fixedMatches = templates.flatMap((template) => template.matches);
      const remainingResult = remainingTournament.sports.some(
        (sport) => sport.maleEnabled || sport.femaleEnabled
      )
        ? generateSchedule2(remainingTournament, undefined, fixedMatches)
        : { success: true, matches: [] as typeof fixedMatches };
      if (!remainingResult.success) {
        result = remainingResult;
      } else {
        const combined = [...fixedMatches, ...remainingResult.matches];
        const customErrors = validateSchedule3(combined, tournament, tournament.sports);
        if (customErrors.length > 0) {
          result = {
            success: false,
            matches: [],
            error: `The uploaded custom fixtures clash with the generated schedule: ${customErrors.slice(0, 5).join(" ")}`,
          };
        } else {
          result = {
            success: true,
            matches: combined,
            summary: "summary" in remainingResult ? remainingResult.summary : undefined,
          };
        }
      }
    } else {
      result = strategy === "schedule2"
        ? generateSchedule2(tournament)
        : generateTournamentSchedule(tournament);
    }

    if (!result.success) {
      return NextResponse.json(
        { error: result.error || "Failed to generate schedule" },
        { status: 400 }
      );
    }

    // Keep the existing schedule intact when generation fails.
    await invalidateStoredScheduleAsync(true);
    await saveStoredMatchesAsync(result.matches, getScheduleFingerprint(config), strategy);

    return NextResponse.json({
      success: true,
      count: result.matches.length,
      strategy,
      summary: "summary" in result ? result.summary : undefined,
      matches: result.matches,
      tournament,
    });
  } catch (err: unknown) {
    console.error("Generate schedule route error:", err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to generate schedule" },
      { status: err instanceof PersistenceUnavailableError ? 503 : 500 }
    );
  }
}
