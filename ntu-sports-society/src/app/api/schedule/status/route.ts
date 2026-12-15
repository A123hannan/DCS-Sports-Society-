import { NextResponse } from "next/server";
import { loadPortalContentAsync } from "@/lib/content-store";
import { activateScheduledTournamentIfDue } from "@/lib/scheduled-tournament-launch";

export async function GET() {
  try {
    const launch = await activateScheduledTournamentIfDue();
    if (launch.error) {
      return NextResponse.json({ error: launch.error }, { status: 409 });
    }
    const tournament = (await loadPortalContentAsync()).tournament;
    return NextResponse.json(
      {
        tournament: {
          id: tournament.id,
          name: tournament.name,
          status: tournament.status,
          days: tournament.status === "live" ? tournament.days : 0,
          startDate: tournament.startDate,
        },
      },
      { headers: { "Cache-Control": "no-store, max-age=0" } }
    );
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to load tournament status." },
      { status: 500 }
    );
  }
}
