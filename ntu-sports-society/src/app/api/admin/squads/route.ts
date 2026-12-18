import { NextRequest, NextResponse } from "next/server";
import {
  getAllSquadsAsync,
  getSquadAsync,
  addOrUpdateSquadAsync,
  deleteSquadAsync,
  addPlayerToSquadAsync,
  removePlayerFromSquadAsync,
} from "@/lib/squad-store";
import { getClasses, getSports } from "@/lib/data";
import { getClassPoolAsync } from "@/lib/class-pool-store";
import { PersistenceUnavailableError } from "@/lib/content-store";

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const teamId = searchParams.get("teamId");
    const sportId = searchParams.get("sportId");

    if (teamId && sportId) {
      const squad = await getSquadAsync(teamId, sportId);
      return NextResponse.json({ ok: true, squad });
    }

    const [squads, poolClasses] = await Promise.all([
      getAllSquadsAsync(true),
      getClassPoolAsync(),
    ]);
    const staticClasses = getClasses();
    const classMap = new Map<string, { id: string; name: string }>();
    for (const c of staticClasses) {
      classMap.set(c.id, { id: c.id, name: c.name });
    }
    for (const c of poolClasses) {
      classMap.set(c.id, { id: c.id, name: c.name });
    }
    const classes = Array.from(classMap.values());
    const sports = getSports();

    return NextResponse.json(
      { ok: true, squads, classes, sports },
      { headers: { "Cache-Control": "no-store, max-age=0" } }
    );
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to load squads" },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { action, teamId, sportId, squad, player, playerRollNo } = body;

    if (!teamId || !sportId) {
      return NextResponse.json({ error: "Missing teamId or sportId" }, { status: 400 });
    }

    if (action === "create_squad" || action === "update_squad") {
      if (!squad) {
        return NextResponse.json({ error: "Missing squad data" }, { status: 400 });
      }
      const existing = await getSquadAsync(teamId, sportId);
      const saved = await addOrUpdateSquadAsync({
        teamId,
        sportId,
        captain: squad.captain || "Captain TBD",
        captainPhone: squad.captainPhone || existing?.captainPhone,
        viceCaptain: squad.viceCaptain || "",
        viceCaptainPhone: squad.viceCaptainPhone || existing?.viceCaptainPhone,
        manager: squad.manager || "",
        players: squad.players || [],
      });
      return NextResponse.json({ ok: true, squad: saved });
    }

    if (action === "add_player") {
      if (!player || !player.name || !player.rollNo) {
        return NextResponse.json({ error: "Player name and roll number are required" }, { status: 400 });
      }
      const updated = await addPlayerToSquadAsync(teamId, sportId, {
        name: player.name.trim(),
        rollNo: player.rollNo.trim(),
        position: player.position?.trim() || "Player",
      });
      return NextResponse.json({ ok: true, squad: updated });
    }

    if (action === "remove_player") {
      if (!playerRollNo) {
        return NextResponse.json({ error: "Missing playerRollNo" }, { status: 400 });
      }
      const updated = await removePlayerFromSquadAsync(teamId, sportId, playerRollNo);
      return NextResponse.json({ ok: true, squad: updated });
    }

    if (action === "delete_squad") {
      const deleted = await deleteSquadAsync(teamId, sportId);
      return NextResponse.json({ ok: true, deleted });
    }

    return NextResponse.json({ error: "Invalid action" }, { status: 400 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Squad operation failed" },
      { status: err instanceof PersistenceUnavailableError ? 503 : 500 }
    );
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const teamId = searchParams.get("teamId");
    const sportId = searchParams.get("sportId");

    if (!teamId || !sportId) {
      return NextResponse.json({ error: "Missing teamId or sportId" }, { status: 400 });
    }

    const deleted = await deleteSquadAsync(teamId, sportId);
    return NextResponse.json({ ok: true, deleted });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to delete squad" },
      { status: err instanceof PersistenceUnavailableError ? 503 : 500 }
    );
  }
}
