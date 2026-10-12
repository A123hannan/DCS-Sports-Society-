import { NextRequest, NextResponse } from "next/server";
import { getRepository } from "@/lib/repository";

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { matchId, winner, score } = body;

    if (!matchId || !winner) {
      return NextResponse.json(
        { error: "matchId and winner are required" },
        { status: 400 }
      );
    }

    const repo = getRepository();
    const result = await repo.recordMatchResult(matchId, winner, score);

    return NextResponse.json({
      success: true,
      match: result.match,
      nextMatchPlaced: result.nextMatchPlaced,
      logEntry: result.logEntry,
      violations: result.violations,
    });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Resolution failed" },
      { status: 500 }
    );
  }
}
