import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { activateScheduledTournamentIfDue } from "@/lib/scheduled-tournament-launch";

export async function POST() {
  try {
    const result = await activateScheduledTournamentIfDue();
    if (result.error) {
      return NextResponse.json(
        { ok: false, error: result.error },
        { status: 409 }
      );
    }
    if (result.status === "live") {
      if (result.launched) {
        revalidatePath("/", "layout");
      }
      return NextResponse.json({
        ok: true,
        status: "live",
        launched: result.launched,
      });
    }
    if (result.pending) {
      return NextResponse.json(
        { ok: true, status: "upcoming", launched: false },
        { status: 202 }
      );
    }
    return NextResponse.json(
      { ok: false, error: "No scheduled tournament launch is pending." },
      { status: 409 }
    );
  } catch (error) {
    console.error("Could not activate scheduled tournament:", error);
    return NextResponse.json(
      { ok: false, error: "Could not activate the scheduled tournament." },
      { status: 500 }
    );
  }
}
