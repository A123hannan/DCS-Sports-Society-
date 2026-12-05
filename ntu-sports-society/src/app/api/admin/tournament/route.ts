import { NextRequest, NextResponse } from "next/server";
import {
  getAllTournaments,
  getAllTournamentsAsync,
  getActiveTournament,
  getTournamentById,
  createTournament,
  updateTournament,
  deleteTournament,
  setTournamentStatus,
  getDefaultDayTimings,
  hasTournamentStoreFile,
  getDefaultSportsConfig,
  syncTournamentFromConfig,
} from "@/lib/tournament-store";
import {
  loadPortalContent,
  loadPortalContentAsync,
  resetTournamentConfig,
  updateTournamentConfig,
} from "@/lib/content-store";
import { getClassPool, getClassPoolAsync } from "@/lib/class-pool-store";
import { deleteClassRepsForClasses, getClassReps } from "@/lib/class-reps-store";
import { invalidateStoredSchedule, invalidateStoredScheduleAsync, resetMatchProgressForLaunch } from "@/lib/match-store";
import { getScheduleFingerprint, isScheduleGenerated } from "@/lib/schedule-store";
import {
  getTournamentEventDates,
  getTournamentEventDatesInRange,
} from "@/lib/tournament-dates";
import { z } from "zod";
import type { Tournament } from "@/lib/types";

const tournamentStatusSchema = z.enum(["draft", "registration", "live", "completed"]);
const timeSchema = z.string().regex(/^(?:[01]\d|2[0-3]):[0-5]\d$/);
const tournamentDateSchema = z.string().refine((value) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
});
const tournamentUpdateSchema = z.object({
  name: z.string().trim().min(1).optional(),
  session: z.string().optional(),
  edition: z.string().optional(),
  startDate: tournamentDateSchema.optional(),
  days: z.number().int().min(2).max(30).optional(),
  dayStartTime: timeSchema.optional(),
  dayEndTime: timeSchema.optional(),
  venue: z.string().optional(),
  description: z.string().optional(),
  dayTimings: z.array(z.object({
    day: z.number().int().positive(),
    startMinutes: z.number().int().min(0).max(1439),
    endMinutes: z.number().int().min(1).max(1440),
    label: z.string().optional(),
  })).optional(),
  classes: z.array(z.string()).optional(),
  sports: z.array(z.object({
    sportId: z.string(),
    name: z.string(),
    maleEnabled: z.boolean(),
    femaleEnabled: z.boolean(),
    matchDurationMinutes: z.number().positive(),
    bufferMinutes: z.number().min(0),
    maxOvers: z.number().positive().optional(),
    halvesMinutes: z.number().positive().optional(),
    venues: z.object({
      male: z.array(z.object({ id: z.string(), name: z.string() })),
      female: z.array(z.object({ id: z.string(), name: z.string() })),
    }),
    dayTimings: z.array(z.object({
      day: z.number().int().positive(),
      startMinutes: z.number().int().min(0).max(1439),
      endMinutes: z.number().int().min(1).max(1440),
      label: z.string().optional(),
    })).optional(),
    genderDayTimings: z.object({
      male: z.array(z.object({
        day: z.number().int().positive(),
        startMinutes: z.number().int().min(0).max(1439),
        endMinutes: z.number().int().min(1).max(1440),
        label: z.string().optional(),
      })).optional(),
      female: z.array(z.object({
        day: z.number().int().positive(),
        startMinutes: z.number().int().min(0).max(1439),
        endMinutes: z.number().int().min(1).max(1440),
        label: z.string().optional(),
      })).optional(),
    }).optional(),
    classIds: z.object({
      male: z.array(z.string()).optional(),
      female: z.array(z.string()).optional(),
    }).optional(),
  })).optional(),
  announcementText: z.string().optional(),
}).strict();

function toTime(minutes: number): string {
  const hours = Math.floor(minutes / 60);
  const remainder = minutes % 60;
  return `${String(hours).padStart(2, "0")}:${String(remainder).padStart(2, "0")}`;
}

function endDateAfterDays(startDate: string, days: number): string {
  return getTournamentEventDates(startDate, days).at(-1) ?? "";
}

function applyTournamentToPortal(tournament: Tournament) {
  const current = loadPortalContent().tournament;
  const dayTimings = tournament.dayTimings.map((timing) => ({
    day: timing.day,
    startTime: toTime(timing.startMinutes),
    endTime: toTime(timing.endMinutes),
  }));
  const configDayTimings = dayTimings.length === tournament.days
    ? dayTimings
    : getDefaultDayTimings(tournament.days).map((timing) => ({
        day: timing.day,
        startTime: toTime(timing.startMinutes),
        endTime: toTime(timing.endMinutes),
      }));
  const status = tournament.status === "completed" ? "completed" : "upcoming";

  return updateTournamentConfig({
    id: tournament.id,
    name: tournament.name,
    session: tournament.session,
    edition: tournament.edition ?? current.edition,
    status,
    startDate: tournament.startDate,
    endDate: tournament.endDate ?? endDateAfterDays(tournament.startDate, tournament.days),
    days: tournament.days,
    dayStartTime: tournament.dayStartTime ?? configDayTimings[0].startTime,
    dayEndTime: tournament.dayEndTime ?? configDayTimings[0].endTime,
    dayTimings: configDayTimings,
    venue: tournament.venue ?? current.venue,
    description: tournament.description ?? current.description,
    announcementNotice: tournament.announcementText ?? current.announcementNotice,
  });
}

function ensureCurrentTournament() {
  const config = loadPortalContent().tournament;
  const tournaments = getAllTournaments();
  if (tournaments.length === 0 && hasTournamentStoreFile()) return null;
  const current = tournaments.find((tournament) => tournament.id === config.id);
  if (!current) {
    return syncTournamentFromConfig(config, getClassPool().map((entry) => entry.id));
  }
  if (!current.sports?.length) {
    return updateTournament(current.id, {
      sports: getDefaultSportsConfig(current.dayTimings),
    }) ?? current;
  }
  return current;
}

export async function GET(req: NextRequest) {
  try {
    await Promise.all([getAllTournamentsAsync(), loadPortalContentAsync()]);
    ensureCurrentTournament();
    if (req.nextUrl.searchParams.get("all") === "true") {
      return NextResponse.json({ tournaments: getAllTournaments() });
    }
    return NextResponse.json({
      tournament: getActiveTournament(),
      tournaments: getAllTournaments(),
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to load tournaments" },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    await Promise.all([getAllTournamentsAsync(), loadPortalContentAsync()]);
    const body: unknown = await req.json();
    if (!body || typeof body !== "object") {
      return NextResponse.json({ error: "Tournament details are required." }, { status: 400 });
    }

    const details = body as Record<string, unknown>;
    const name = typeof details.name === "string" ? details.name.trim() : "";
    if (!name) {
      return NextResponse.json({ error: "Tournament name is required." }, { status: 400 });
    }
    const startDate = typeof details.startDate === "string"
      ? details.startDate
      : new Date().toISOString().slice(0, 10);
    const endDate = typeof details.endDate === "string" ? details.endDate : "";
    const parsedStartDate = new Date(`${startDate}T00:00:00.000Z`);
    const parsedEndDate = new Date(`${endDate}T00:00:00.000Z`);
    if (
      !/^\d{4}-\d{2}-\d{2}$/.test(startDate) ||
      Number.isNaN(parsedStartDate.getTime()) ||
      parsedStartDate.toISOString().slice(0, 10) !== startDate
    ) {
      return NextResponse.json({ error: "Enter a valid tournament start date." }, { status: 400 });
    }
    if (
      !/^\d{4}-\d{2}-\d{2}$/.test(endDate) ||
      Number.isNaN(parsedEndDate.getTime()) ||
      parsedEndDate.toISOString().slice(0, 10) !== endDate
    ) {
      return NextResponse.json({ error: "Enter a valid tournament end date." }, { status: 400 });
    }
    const days = getTournamentEventDatesInRange(startDate, endDate).length;
    if (days < 2 || days > 30) {
      return NextResponse.json(
        { error: "Choose a date range containing between 2 and 30 weekdays." },
        { status: 400 }
      );
    }

    const created = createTournament({
      name,
      session: typeof details.session === "string" && details.session.trim()
        ? details.session.trim()
        : "New Session",
      startDate,
        endDate,
        days,
      classes: getClassPool().map((entry) => entry.id),
      status: "draft",
      dayTimings: getDefaultDayTimings(days),
    });
    return NextResponse.json({ tournament: created }, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to create tournament" },
      { status: 500 }
    );
  }
}

export async function PUT(req: NextRequest) {
  try {
    const body: unknown = await req.json();
    if (!body || typeof body !== "object") {
      return NextResponse.json({ error: "Tournament details are required." }, { status: 400 });
    }
    const { id, status, activate, ...updates } = body as Record<string, unknown>;
    if (typeof id !== "string" || !id.trim()) {
      return NextResponse.json({ error: "Tournament ID is required." }, { status: 400 });
    }
    const existing = getTournamentById(id);
    if (!existing) {
      return NextResponse.json({ error: "Tournament not found." }, { status: 404 });
    }

    if (activate === true) {
      if (existing.status === "completed") {
        return NextResponse.json(
          { error: "Completed tournaments are archived and cannot be made current." },
          { status: 409 }
        );
      }
      const current = setTournamentStatus(id, "registration");
      if (!current) {
        return NextResponse.json({ error: "Tournament not found." }, { status: 404 });
      }
      invalidateStoredSchedule();
      const config = applyTournamentToPortal(current);
      const synced = syncTournamentFromConfig(config, current.classes);
      return NextResponse.json({ tournament: synced, config });
    }

    if (status !== undefined) {
      const parsedStatus = tournamentStatusSchema.safeParse(status);
      if (!parsedStatus.success) {
        return NextResponse.json({ error: "Invalid tournament status." }, { status: 400 });
      }
      const currentConfig = loadPortalContent().tournament;
      if (currentConfig.id !== id) {
        return NextResponse.json(
          { error: "Make this tournament current before changing its public status." },
          { status: 409 }
        );
      }
      const tournamentStatus = parsedStatus.data;
      if (
        tournamentStatus === "live" &&
        !isScheduleGenerated(getScheduleFingerprint(currentConfig))
      ) {
        return NextResponse.json(
          { error: "Generate and validate the tournament schedule before publishing it live." },
          { status: 409 }
        );
      }
      const updated = setTournamentStatus(id, tournamentStatus);
      if (!updated) {
        return NextResponse.json({ error: "Tournament not found." }, { status: 404 });
      }
      const configStatus = tournamentStatus === "live"
        ? "live"
        : tournamentStatus === "completed"
          ? "completed"
          : "upcoming";
      const config = updateTournamentConfig({ status: configStatus });
      if (configStatus === "live" && currentConfig.status !== "live") {
        resetMatchProgressForLaunch();
      }
      return NextResponse.json({ tournament: updated, config });
    }

    const updateResult = tournamentUpdateSchema.safeParse(updates);
    if (!updateResult.success) {
      return NextResponse.json(
        { error: updateResult.error.issues.map((issue) => issue.message).join(" ") },
        { status: 400 }
      );
    }
    const availableClassIds = new Set((await getClassPoolAsync()).map((entry) => entry.id));
    const invalidClassIds = updateResult.data.sports?.flatMap((sport) =>
      ["male", "female"].flatMap((gender) =>
        (sport.classIds?.[gender as "male" | "female"] ?? [])
          .filter((classId) => !availableClassIds.has(classId))
          .map((classId) => `${sport.name} ${gender}: ${classId}`)
      )
    ) ?? [];
    if (invalidClassIds.length > 0) {
      return NextResponse.json(
        { error: `Selected classes must exist in the main class pool: ${invalidClassIds.join(", ")}` },
        { status: 400 }
      );
    }
    const updated = updateTournament(id, updateResult.data);
    if (!updated) {
      return NextResponse.json({ error: "Tournament not found." }, { status: 404 });
    }
    if (loadPortalContent().tournament.id === id) {
      invalidateStoredSchedule();
      const config = applyTournamentToPortal(updated);
      const synced = syncTournamentFromConfig(config, updated.classes);
      return NextResponse.json({ tournament: synced, config });
    }
    return NextResponse.json({ tournament: updated });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to update tournament" },
      { status: 500 }
    );
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const body: unknown = await req.json();
    const id =
      body && typeof body === "object" && "id" in body && typeof body.id === "string"
        ? body.id
        : "";
    if (!id) {
      return NextResponse.json({ error: "Tournament ID is required." }, { status: 400 });
    }
    const target = getTournamentById(id);
    if (!target) {
      return NextResponse.json({ error: "Tournament not found." }, { status: 404 });
    }

    const currentConfig = loadPortalContent().tournament;
    const removesCurrent = currentConfig.id === id;
    const remaining = getAllTournaments().filter((tournament) => tournament.id !== id);
    if (!deleteTournament(id)) {
      return NextResponse.json({ error: "Tournament not found." }, { status: 404 });
    }

    const participatingElsewhere = new Set(remaining.flatMap((tournament) => tournament.classes));
    const orphanedClasses = new Set(
      target.classes.filter((classId) => !participatingElsewhere.has(classId))
    );
    const repsDeleted = deleteClassRepsForClasses(orphanedClasses);

    let config = currentConfig;
    if (removesCurrent) {
      // Permanently wipe all matches, live match states, assignments, and scores for the deleted current tournament
      await invalidateStoredScheduleAsync(true);
      const replacement = remaining.find((tournament) => tournament.status !== "completed");
      if (replacement) {
        const activated = setTournamentStatus(replacement.id, "registration");
        if (!activated) throw new Error("Could not activate the replacement tournament.");
        config = applyTournamentToPortal(activated);
        syncTournamentFromConfig(config, activated.classes);
      } else {
        config = resetTournamentConfig();
      }
    }

    const remainingReps = getClassReps().length;
    return NextResponse.json({
      success: true,
      deletedTournamentId: id,
      deletedRepresentatives: repsDeleted,
      remainingRepresentatives: remainingReps,
      config,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to delete tournament" },
      { status: 500 }
    );
  }
}
