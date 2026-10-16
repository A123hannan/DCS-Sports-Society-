import { NextRequest, NextResponse } from "next/server";
import {
  getAllTournaments,
  getActiveTournament,
  createTournament,
  updateTournament,
  deleteTournament,
  setTournamentStatus,
  getDefaultDayTimings,
  getDefaultSportsConfig,
} from "@/lib/tournament-store";
import { invalidateStoredSchedule } from "@/lib/match-store";

export async function GET(req: NextRequest) {
  try {
    const all = req.nextUrl.searchParams.get("all") === "true";
    if (all) {
      return NextResponse.json({ tournaments: getAllTournaments() });
    }
    const active = getActiveTournament();
    return NextResponse.json({
      tournament: active,
      defaultTimings: getDefaultDayTimings(5),
      defaultSports: getDefaultSportsConfig(),
    });
  } catch (err: unknown) {
    return NextResponse.json({ error: err instanceof Error ? err.message : "Failed to load tournament" }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    if (!body.name) {
      return NextResponse.json({ error: "Tournament name is required" }, { status: 400 });
    }
    const created = createTournament(body);
    invalidateStoredSchedule();
    return NextResponse.json({ tournament: created });
  } catch (err: unknown) {
    return NextResponse.json({ error: err instanceof Error ? err.message : "Failed to create tournament" }, { status: 500 });
  }
}

export async function PUT(req: NextRequest) {
  try {
    const body = await req.json();
    const { id, status, ...rest } = body;
    if (!id) {
      return NextResponse.json({ error: "Tournament ID required" }, { status: 400 });
    }

    if (status) {
      const updatedStatus = setTournamentStatus(id, status);
      if (!updatedStatus) {
        return NextResponse.json({ error: "Tournament not found" }, { status: 404 });
      }
      return NextResponse.json({ tournament: updatedStatus });
    }

    const updated = updateTournament(id, rest);
    if (!updated) {
      return NextResponse.json({ error: "Tournament not found" }, { status: 404 });
    }
    invalidateStoredSchedule();
    return NextResponse.json({ tournament: updated });
  } catch (err: unknown) {
    return NextResponse.json({ error: err instanceof Error ? err.message : "Failed to update tournament" }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const { id } = await req.json();
    if (!id) {
      return NextResponse.json({ error: "Tournament ID required" }, { status: 400 });
    }
    const success = deleteTournament(id);
    if (!success) {
      return NextResponse.json({ error: "Tournament not found" }, { status: 404 });
    }
    invalidateStoredSchedule();
    return NextResponse.json({ success: true });
  } catch (err: unknown) {
    return NextResponse.json({ error: err instanceof Error ? err.message : "Failed to delete tournament" }, { status: 500 });
  }
}
