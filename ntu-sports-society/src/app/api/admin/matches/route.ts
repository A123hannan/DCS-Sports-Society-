import { NextRequest, NextResponse } from "next/server";
import { getAllEnrichedMatches } from "@/lib/match-store";

export async function GET(req: NextRequest) {
  try {
    const showAll = req.nextUrl.searchParams.get("all") === "true";
    const matches = getAllEnrichedMatches(showAll);
    const visibleMatches = showAll
      ? matches
      : matches.map(({ assignment, ...match }) => ({
          ...match,
          assignment: assignment
            ? { umpireName: assignment.umpireName, task: assignment.task }
            : null,
        }));
    return NextResponse.json({ matches: visibleMatches });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to load matches" },
      { status: 500 }
    );
  }
}
