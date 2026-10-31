import { NextRequest, NextResponse } from "next/server";
import { getActiveTournament, getTournamentById } from "@/lib/tournament-store";
import { getDefaultSportsConfig } from "@/lib/tournament-store";
import { getClassPool } from "@/lib/class-pool-store";
import { loadPortalContent } from "@/lib/content-store";
import { generateTournamentSchedule } from "@/lib/scheduler/tournament-scheduler";
import { getScheduleFingerprint, saveStoredMatchesAsync } from "@/lib/schedule-store";
import { invalidateStoredScheduleAsync } from "@/lib/match-store";
import type { DayTiming, Tournament } from "@/lib/types";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json().catch(() => ({}));
    const tournamentId = body.tournamentId;

    const storedTournament = tournamentId
      ? getTournamentById(tournamentId)
      : getActiveTournament();
    const config = loadPortalContent().tournament;
    if (!storedTournament || storedTournament.id !== config.id) {
      return NextResponse.json(
        { error: "Make the tournament current before generating its schedule." },
        { status: 409 }
      );
    }
    // Always use the live class pool so newly added classes are included
    const classIds = getClassPool().map((entry) => entry.id);
    const timeToMinutes = (time: string) => {
      const [hours, minutes] = time.split(":").map(Number);
      return hours * 60 + minutes;
    };
    const dayTimings: DayTiming[] = config.dayTimings.map((timing) => ({
      day: timing.day,
      startMinutes: timeToMinutes(timing.startTime),
      endMinutes: timeToMinutes(timing.endTime),
      label: timing.day === config.days ? `Day ${timing.day} (Finals Day)` : `Day ${timing.day}`,
    }));
    const tournament: Tournament = {
      id: storedTournament?.id ?? config.id,
      name: storedTournament?.name ?? config.name,
      session: storedTournament?.session ?? config.session,
      status: storedTournament?.status ?? "draft",
      days: config.days,
      startDate: config.startDate,
      dayTimings,
      sports: storedTournament?.sports.length ? storedTournament.sports : getDefaultSportsConfig(),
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

    // Clear previous schedule and live match operational data permanently so schedule is generated fresh from scratch
    await invalidateStoredScheduleAsync(true);

    const result = generateTournamentSchedule(tournament);

    if (!result.success) {
      return NextResponse.json(
        { error: result.error || "Failed to generate schedule" },
        { status: 400 }
      );
    }

    await saveStoredMatchesAsync(result.matches, getScheduleFingerprint(config));

    return NextResponse.json({
      success: true,
      count: result.matches.length,
      matches: result.matches,
      tournament,
    });
  } catch (err: unknown) {
    console.error("Generate schedule route error:", err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to generate schedule" },
      { status: 500 }
    );
  }
}
