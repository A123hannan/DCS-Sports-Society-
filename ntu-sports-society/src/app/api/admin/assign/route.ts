import { NextRequest, NextResponse } from "next/server";
import { setMatchAssignment, unassignMatch } from "@/lib/match-store";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { matchId, umpireId, umpireName, umpireEmail, task, rules, action } = body;

    if (!matchId) {
      return NextResponse.json({ error: "Missing matchId" }, { status: 400 });
    }

    // Handle Unassign action via POST
    if (action === "unassign") {
      const removed = unassignMatch(matchId);
      return NextResponse.json({ ok: true, unassigned: removed });
    }

    if (!umpireName) {
      return NextResponse.json({ error: "Missing umpireName" }, { status: 400 });
    }

    const assignment = setMatchAssignment(matchId, {
      umpireId: umpireId || "custom",
      umpireName,
      umpireEmail: umpireEmail || "",
      task: task || "Match Umpire & Live Scorer",
      rules: rules || "Standard DCS Sports Gala Rules apply. Duration strictly enforced.",
    });

    return NextResponse.json({ ok: true, assignment });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Assignment failed" },
      { status: 500 }
    );
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const matchId = searchParams.get("matchId");

    if (!matchId) {
      return NextResponse.json({ error: "Missing matchId" }, { status: 400 });
    }

    const removed = unassignMatch(matchId);
    return NextResponse.json({ ok: true, unassigned: removed });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Unassign failed" },
      { status: 500 }
    );
  }
}
