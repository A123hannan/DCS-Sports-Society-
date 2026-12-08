import { NextRequest, NextResponse } from "next/server";
import { getStoredMatchesAsync } from "@/lib/schedule-store";
import {
  getAllEnrichedMatches,
  hydrateMatchStoreFromSupabase,
  loadStore,
  undoLastMatchUpdate,
  resetMatchScore,
} from "@/lib/match-store";
import * as contentStore from "@/lib/content-store";
import { canScoreMatch, getScorerIdentity } from "@/lib/auth/scorer-authorization";

export async function POST(req: NextRequest) {
  try {
    const identity = getScorerIdentity(req);
    if (!identity) {
      return NextResponse.json({ error: "Authentication required." }, { status: 401 });
    }
    await hydrateMatchStoreFromSupabase();
    const content = Object.prototype.hasOwnProperty.call(contentStore, "loadPortalContentAsync")
      ? await contentStore.loadPortalContentAsync()
      : contentStore.loadPortalContent();
    if (content.tournament.status !== "live") {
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

    const storedSchedule = await getStoredMatchesAsync();
    const matches = getAllEnrichedMatches(true, storedSchedule?.length ? storedSchedule : undefined);
    if (!canScoreMatch(identity, matchId, matches)) {
      return NextResponse.json({ error: "You are not assigned to score this match." }, { status: 403 });
    }
    const activeMatch = matches.find((match) => match.id === matchId);
    if (!activeMatch) {
      return NextResponse.json({ error: "Match not found in the active schedule." }, { status: 404 });
    }

    if (action === "reset_all") {
      const currentStatus = activeMatch.status;
      if (currentStatus === "live" || currentStatus === "finished") {
        return NextResponse.json(
          { error: "A match cannot be reset after it has started. Use score correction to undo the latest action." },
          { status: 409 }
        );
      }
      const state = resetMatchScore(matchId);
      return NextResponse.json({ ok: true, state, reset: true });
    }

    const store = loadStore();
    const currentStatus = activeMatch.status;
    const history = store.scoreHistory[matchId] ?? [];
    const previousState = history[history.length - 1]?.previousState;
    if (
      (currentStatus === "live" || currentStatus === "finished") &&
      (!previousState || previousState.status === "scheduled")
    ) {
      return NextResponse.json(
        { error: "The match start cannot be undone. Score corrections may undo scoring actions only." },
        { status: 409 }
      );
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
