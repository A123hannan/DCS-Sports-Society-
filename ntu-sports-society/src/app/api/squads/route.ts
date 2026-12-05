import { NextRequest, NextResponse } from "next/server";
import { getClassPool } from "@/lib/class-pool-store";
import { getSquad } from "@/lib/squad-store";

export async function GET(req: NextRequest) {
  const teamId = req.nextUrl.searchParams.get("teamId");
  const sportId = req.nextUrl.searchParams.get("sportId");
  if (!teamId || !sportId) {
    return NextResponse.json(
      { error: "Team and sport are required." },
      { status: 400, headers: { "Cache-Control": "no-store" } }
    );
  }

  const squad = getSquad(teamId, sportId);
  const classId = teamId.replace(/-[mf]$/, "");
  const className = getClassPool().find((item) => item.id === classId)?.name ?? classId;

  return NextResponse.json(
    {
      className,
      squad: squad
        ? {
            teamId: squad.teamId,
            sportId: squad.sportId,
            captain: squad.captain,
            viceCaptain: squad.viceCaptain,
            manager: squad.manager,
            players: squad.players,
          }
        : null,
    },
    { headers: { "Cache-Control": "no-store" } }
  );
}
