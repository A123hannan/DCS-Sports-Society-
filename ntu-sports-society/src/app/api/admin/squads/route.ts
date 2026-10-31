import { NextRequest, NextResponse } from "next/server";
import {
  getAllSquads,
  getSquad,
  addOrUpdateSquad,
  deleteSquad,
  addPlayerToSquad,
  removePlayerFromSquad,
} from "@/lib/squad-store";
import { getClasses, getSports } from "@/lib/data";
import { getClassPoolAsync } from "@/lib/class-pool-store";

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const teamId = searchParams.get("teamId");
    const sportId = searchParams.get("sportId");

    if (teamId && sportId) {
      const squad = getSquad(teamId, sportId);
      return NextResponse.json({ ok: true, squad });
    }

    const squads = getAllSquads();
    const staticClasses = getClasses();
    const poolClasses = await getClassPoolAsync();
    const classMap = new Map<string, { id: string; name: string }>();
    for (const c of staticClasses) {
      classMap.set(c.id, { id: c.id, name: c.name });
    }
    for (const c of poolClasses) {
      classMap.set(c.id, { id: c.id, name: c.name });
    }
    const classes = Array.from(classMap.values());
    const sports = getSports();

    return NextResponse.json({ ok: true, squads, classes, sports });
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

    // 1. Create or update entire squad
    if (action === "create_squad" || action === "update_squad") {
      if (!squad) {
        return NextResponse.json({ error: "Missing squad data" }, { status: 400 });
      }
      const existing = getSquad(teamId, sportId);
      const saved = addOrUpdateSquad({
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

    // 2. Add individual player to squad
    if (action === "add_player") {
      if (!player || !player.name || !player.rollNo) {
        return NextResponse.json({ error: "Player name and roll number are required" }, { status: 400 });
      }
      const updated = addPlayerToSquad(teamId, sportId, {
        name: player.name.trim(),
        rollNo: player.rollNo.trim(),
        position: player.position?.trim() || "Player",
      });
      return NextResponse.json({ ok: true, squad: updated });
    }

    // 3. Remove individual player from squad
    if (action === "remove_player") {
      if (!playerRollNo) {
        return NextResponse.json({ error: "Missing playerRollNo" }, { status: 400 });
      }
      const updated = removePlayerFromSquad(teamId, sportId, playerRollNo);
      return NextResponse.json({ ok: true, squad: updated });
    }

    // 4. Delete whole squad
    if (action === "delete_squad") {
      const deleted = deleteSquad(teamId, sportId);
      return NextResponse.json({ ok: true, deleted });
    }

    return NextResponse.json({ error: "Invalid action" }, { status: 400 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Squad operation failed" },
      { status: 500 }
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

    const deleted = deleteSquad(teamId, sportId);
    return NextResponse.json({ ok: true, deleted });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to delete squad" },
      { status: 500 }
    );
  }
}
