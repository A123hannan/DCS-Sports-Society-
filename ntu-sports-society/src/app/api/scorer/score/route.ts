import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import {
  getAllEnrichedMatches,
  updateMatchLiveScore,
  type LiveMatchState,
} from "@/lib/match-store";
import { loadPortalContent } from "@/lib/content-store";
import { canScoreMatch, getScorerIdentity } from "@/lib/auth/scorer-authorization";

const ScoreUpdateSchema = z.object({
  matchId: z.string().trim().min(1),
  status: z.enum(["scheduled", "live", "finished", "completed"]).optional(),
  homeScore: z.number().int().min(0).optional(),
  awayScore: z.number().int().min(0).optional(),
  scoreNote: z.string().max(500).optional(),
  currentOver: z.string().max(20).optional(),
  maxOvers: z.number().int().min(1).max(50).optional(),
  innings: z.union([z.literal(1), z.literal(2)]).optional(),
  firstInningsScore: z
    .object({
      runs: z.number().int(),
      wickets: z.number().int(),
      team: z.string(),
    })
    .nullable()
    .optional(),
  balls: z.number().int().min(0).optional(),
  wickets: z.number().int().min(0).max(10).optional(),
  battingTeam: z.enum(["home", "away"]).optional(),
  winner: z.string().nullable().optional(),
  loser: z.string().nullable().optional(),
  recentEvents: z.array(z.string().max(200)).max(20).optional(),
});

export async function POST(req: NextRequest) {
  try {
    const parsed = ScoreUpdateSchema.safeParse(await req.json());
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues.map((issue) => issue.message).join(" ") },
        { status: 400 }
      );
    }
    const {
      matchId,
      status,
      homeScore,
      awayScore,
      scoreNote,
      currentOver,
      maxOvers,
      innings,
      firstInningsScore,
      balls,
      wickets,
      battingTeam,
      winner,
      loser,
      recentEvents,
    } = parsed.data;

    const identity = getScorerIdentity(req);
    if (!identity) {
      return NextResponse.json({ error: "Authentication required" }, { status: 401 });
    }
    if (loadPortalContent().tournament.status !== "live") {
      return NextResponse.json({ error: "Scoring is available only while the tournament is live." }, { status: 409 });
    }

    if (typeof matchId !== "string" || !matchId.trim()) {
      return NextResponse.json({ error: "Missing matchId" }, { status: 400 });
    }
    if (!canScoreMatch(identity, matchId)) {
      return NextResponse.json({ error: "You are not assigned to score this match." }, { status: 403 });
    }
    const match = getAllEnrichedMatches(true).find((item) => item.id === matchId);
    if (!match) {
      return NextResponse.json({ error: "Match not found in the active schedule." }, { status: 404 });
    }
    if (
      winner !== undefined &&
      winner !== null &&
      winner !== match.homeTeamId &&
      winner !== match.awayTeamId
    ) {
      return NextResponse.json({ error: "The winner must be one of the teams in this match." }, { status: 400 });
    }

    const normalizedStatus = status === "completed" ? "finished" : (status || "live");
    const update: Partial<LiveMatchState> = { status: normalizedStatus };
    if (homeScore !== undefined) update.homeScore = homeScore;
    if (awayScore !== undefined) update.awayScore = awayScore;
    if (scoreNote !== undefined) update.scoreNote = scoreNote;
    if (currentOver !== undefined) update.currentOver = currentOver;
    if (maxOvers !== undefined) update.maxOvers = maxOvers;
    if (innings !== undefined) update.innings = innings;
    if (firstInningsScore !== undefined) update.firstInningsScore = firstInningsScore;
    if (balls !== undefined) update.balls = balls;
    if (wickets !== undefined) update.wickets = wickets;
    if (battingTeam !== undefined) update.battingTeam = battingTeam;
    if (winner !== undefined) update.winner = winner;
    if (loser !== undefined) update.loser = loser;
    if (recentEvents !== undefined) update.recentEvents = recentEvents;

    const updated = updateMatchLiveScore(matchId, update);

    return NextResponse.json({ ok: true, state: updated });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Score update failed" },
      { status: 500 }
    );
  }
}
