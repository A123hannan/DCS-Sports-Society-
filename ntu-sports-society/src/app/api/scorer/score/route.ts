import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import {
  getAllEnrichedMatches,
  updateMatchLiveScore,
  type LiveMatchState,
} from "@/lib/match-store";
import { getStoredMatchesAsync } from "@/lib/schedule-store";
import * as contentStore from "@/lib/content-store";
import { canScoreMatch, getScorerIdentity } from "@/lib/auth/scorer-authorization";
import { hydrateMatchStoreFromSupabase } from "@/lib/match-store";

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
  badmintonTargetPoints: z.number().int().min(1).max(100).optional(),
  badmintonMaxSets: z.number().int().min(1).max(9).optional(),
  badmintonSets: z.array(z.object({ home: z.number().int(), away: z.number().int() })).optional(),
  currentSetHome: z.number().int().min(0).optional(),
  currentSetAway: z.number().int().min(0).optional(),
  ttTargetPoints: z.number().int().min(1).max(100).optional(),
  ttMaxGames: z.number().int().min(1).max(9).optional(),
  ttGames: z.array(z.object({ home: z.number().int(), away: z.number().int() })).optional(),
  currentGameHome: z.number().int().min(0).optional(),
  currentGameAway: z.number().int().min(0).optional(),
  footballHalfMinutes: z.number().int().min(1).max(90).optional(),
  footballPeriod: z.string().max(50).optional(),
  basketballMaxQuarters: z.number().int().min(1).max(8).optional(),
  basketballQuarterMinutes: z.number().int().min(1).max(30).optional(),
  basketballQuarter: z.number().int().min(1).max(8).optional(),
  matchSeconds: z.number().int().min(0).optional(),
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
      badmintonTargetPoints,
      badmintonMaxSets,
      badmintonSets,
      currentSetHome,
      currentSetAway,
      ttTargetPoints,
      ttMaxGames,
      ttGames,
      currentGameHome,
      currentGameAway,
      footballHalfMinutes,
      footballPeriod,
      basketballMaxQuarters,
      basketballQuarterMinutes,
      basketballQuarter,
      matchSeconds,
    } = parsed.data;

    const identity = getScorerIdentity(req);
    if (!identity) {
      return NextResponse.json({ error: "Authentication required" }, { status: 401 });
    }
    await hydrateMatchStoreFromSupabase();
    const content = Object.prototype.hasOwnProperty.call(contentStore, "loadPortalContentAsync")
      ? await contentStore.loadPortalContentAsync()
      : contentStore.loadPortalContent();
    if (content.tournament.status !== "live") {
      return NextResponse.json({ error: "Scoring is available only while the tournament is live." }, { status: 409 });
    }

    if (typeof matchId !== "string" || !matchId.trim()) {
      return NextResponse.json({ error: "Missing matchId" }, { status: 400 });
    }
    const storedSchedule = await getStoredMatchesAsync();
    const matches = getAllEnrichedMatches(true, storedSchedule?.length ? storedSchedule : undefined);
    if (!canScoreMatch(identity, matchId, matches)) {
      return NextResponse.json({ error: "You are not assigned to score this match." }, { status: 403 });
    }
    const match = matches.find((item) => item.id === matchId);
    if (!match) {
      return NextResponse.json({ error: "Match not found in the active schedule." }, { status: 404 });
    }
    if (match.status === "finished") {
      return NextResponse.json({ error: "This match is finished. Use score correction to undo the latest action." }, { status: 409 });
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
    if (match.status === "live" && normalizedStatus === "scheduled") {
      return NextResponse.json({ error: "A live match cannot be returned to scheduled status." }, { status: 409 });
    }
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
    if (badmintonTargetPoints !== undefined) update.badmintonTargetPoints = badmintonTargetPoints;
    if (badmintonMaxSets !== undefined) update.badmintonMaxSets = badmintonMaxSets;
    if (badmintonSets !== undefined) update.badmintonSets = badmintonSets;
    if (currentSetHome !== undefined) update.currentSetHome = currentSetHome;
    if (currentSetAway !== undefined) update.currentSetAway = currentSetAway;
    if (ttTargetPoints !== undefined) update.ttTargetPoints = ttTargetPoints;
    if (ttMaxGames !== undefined) update.ttMaxGames = ttMaxGames;
    if (ttGames !== undefined) update.ttGames = ttGames;
    if (currentGameHome !== undefined) update.currentGameHome = currentGameHome;
    if (currentGameAway !== undefined) update.currentGameAway = currentGameAway;
    if (footballHalfMinutes !== undefined) update.footballHalfMinutes = footballHalfMinutes;
    if (footballPeriod !== undefined) update.footballPeriod = footballPeriod;
    if (basketballMaxQuarters !== undefined) update.basketballMaxQuarters = basketballMaxQuarters;
    if (basketballQuarterMinutes !== undefined) update.basketballQuarterMinutes = basketballQuarterMinutes;
    if (basketballQuarter !== undefined) update.basketballQuarter = basketballQuarter;
    if (matchSeconds !== undefined) update.matchSeconds = matchSeconds;

    const updated = updateMatchLiveScore(matchId, update);

    return NextResponse.json({ ok: true, state: updated });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Score update failed" },
      { status: 500 }
    );
  }
}
