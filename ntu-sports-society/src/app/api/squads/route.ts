import { NextRequest, NextResponse } from "next/server";
import * as classPoolStore from "@/lib/class-pool-store";
import * as squadStore from "@/lib/squad-store";

export async function GET(req: NextRequest) {
  const teamId = req.nextUrl.searchParams.get("teamId");
  const sportId = req.nextUrl.searchParams.get("sportId");
  if (!teamId || !sportId) {
    return NextResponse.json(
      { error: "Team and sport are required." },
      { status: 400, headers: { "Cache-Control": "no-store" } }
    );
  }

  const squad = Object.prototype.hasOwnProperty.call(squadStore, "getSquadAsync")
    ? await squadStore.getSquadAsync(teamId, sportId)
    : squadStore.getSquad(teamId, sportId);
  const classId = teamId.replace(/-[mf]$/, "");
  const pool = Object.prototype.hasOwnProperty.call(classPoolStore, "getClassPoolAsync")
    ? await classPoolStore.getClassPoolAsync()
    : classPoolStore.getClassPool();
  const className = pool.find((item) => item.id === classId)?.name ?? classId;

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
