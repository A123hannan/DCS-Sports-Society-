import { NextRequest, NextResponse } from "next/server";
import { getStoredMatches } from "@/lib/schedule-store";
import { undoLastMatchUpdate, resetMatchScore } from "@/lib/match-store";
import { loadPortalContent } from "@/lib/content-store";
import { canScoreMatch, getScorerIdentity } from "@/lib/auth/scorer-authorization";

export async function POST(req: NextRequest) {
  try {
    const identity = getScorerIdentity(req);
    if (!identity) {
      return NextResponse.json({ error: "Authentication required." }, { status: 401 });
    }
    if (loadPortalContent().tournament.status !== "live") {
      return NextResponse.json({ error: "Score corrections are available only while the tournament is live." }, { status: 409 });
    }

    const body: unknown = await req.json();
    if (
      typeof body !== "object" ||
      body === null ||
      !("matchId" in body) ||
      typeof (body as { matchId: unknown }).matchId !== "string" ||
      (body as { matchId: string }).matchId.trim().length === 0
    ) {
      return NextResponse.json({ error: "A valid matchId is required." }, { status: 400 });
    }
    const matchId = (body as { matchId: string }).matchId.trim();
    const action = (body as { action?: string }).action;

    if (!canScoreMatch(identity, matchId)) {
      return NextResponse.json({ error: "You are not assigned to score this match." }, { status: 403 });
    }
    if (!getStoredMatches().some((match) => match.id === matchId)) {
      return NextResponse.json({ error: "Match not found in the active schedule." }, { status: 404 });
    }

    if (action === "reset_all") {
      const state = resetMatchScore(matchId);
      return NextResponse.json({ ok: true, state, reset: true });
    }

    const state = undoLastMatchUpdate(matchId);
    if (!state) {
      return NextResponse.json({ error: "There is no score action to undo for this match." }, { status: 409 });
    }
    return NextResponse.json({ ok: true, state });
  } catch (error: unknown) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Could not undo the latest score action." },
      { status: 500 }
    );
  }
}
