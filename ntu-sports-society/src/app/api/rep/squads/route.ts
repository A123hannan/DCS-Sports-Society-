import { NextRequest, NextResponse } from "next/server";
import { findClassRepByEmail } from "@/lib/class-reps-store";
import { getAllSquads, addOrUpdateSquad } from "@/lib/squad-store";
import { getActiveTournament } from "@/lib/tournament-store";
import { getClassPool } from "@/lib/class-pool-store";
import { isScheduleGenerated } from "@/lib/schedule-store";
import { getSports } from "@/lib/data";
import { z } from "zod";

const SquadInputSchema = z.object({
  teamId: z.string().min(1).max(100),
  sportId: z.string().min(1).max(100),
  captain: z.string().trim().min(1).max(100),
  captainPhone: z.string().trim().min(3).max(40).regex(/^[+()\d][\d\s()+-]{2,39}$/, "Enter a valid captain phone number."),
  viceCaptain: z.string().trim().max(100).optional(),
  viceCaptainPhone: z.string().trim().min(3).max(40).regex(/^[+()\d][\d\s()+-]{2,39}$/, "Enter a valid vice-captain phone number.").optional(),
  manager: z.string().trim().max(100).optional(),
  players: z.array(z.object({
    name: z.string().trim().min(1).max(100),
    rollNo: z.string().trim().min(1).max(50),
    position: z.string().trim().max(100).optional(),
  })).max(100),
});

function getSessionUser(req: NextRequest) {
  const raw = req.cookies.get("ntu_session")?.value;
  if (!raw) return null;
  try {
    return JSON.parse(Buffer.from(raw, "base64").toString("utf-8")) as {
      role: string;
      email: string;
      name?: string;
    };
  } catch {
    return null;
  }
}

export async function GET(req: NextRequest) {
  try {
    const session = getSessionUser(req);
    if (!session) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    let classId = "";
    let repName = session.name || "Class Representative";
    let allowedSports: string[] = [];

    if (session.role === "admin") {
      classId = req.nextUrl.searchParams.get("classId") || "";
      allowedSports = []; // admin can see all
    } else if (session.role === "class_rep") {
      const rep = findClassRepByEmail(session.email);
      if (!rep) {
        return NextResponse.json({ error: "Representative profile not found" }, { status: 404 });
      }
      classId = rep.classId;
      repName = rep.name;
      allowedSports = rep.sportIds || [];
    } else {
      return NextResponse.json({ error: "Forbidden: Class Rep access required" }, { status: 403 });
    }

    const pool = getClassPool();
    const classInfo = pool.find((c) => c.id === classId) || { id: classId, name: classId };
    const tournament = getActiveTournament();
    const isLocked = isScheduleGenerated() || tournament?.status === "live" || tournament?.status === "completed";

    // Filter squads belonging to this class (men and women)
    const allSquads = getAllSquads();
    const classSquads = allSquads.filter(
      (s) => s.teamId === `${classId}-m` || s.teamId === `${classId}-f`
    );

    return NextResponse.json({
      classId,
      className: classInfo.name,
      repName,
      allowedSports,
      tournament: tournament ? { id: tournament.id, name: tournament.name, status: tournament.status } : null,
      isLocked,
      squads: classSquads,
    });
  } catch (err: unknown) {
    return NextResponse.json({ error: err instanceof Error ? err.message : "Failed to load squads" }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const session = getSessionUser(req);
    if (!session) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const parsed = SquadInputSchema.safeParse(await req.json());
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues.map((issue) => issue.message).join(" ") },
        { status: 400 },
      );
    }
    const { teamId, sportId, captain, captainPhone, viceCaptain, viceCaptainPhone, manager, players } = parsed.data;
    if (viceCaptain && !viceCaptainPhone) {
      return NextResponse.json({ error: "A phone number is required when a vice captain is provided." }, { status: 400 });
    }
    if (!getSports().some((sport) => sport.id === sportId)) {
      return NextResponse.json({ error: "Choose a supported sport." }, { status: 400 });
    }

    // Check lock
    const tournament = getActiveTournament();
    if (tournament && (tournament.status === "live" || tournament.status === "completed")) {
      return NextResponse.json(
        { error: "Roster editing is locked because the tournament is live or completed." },
        { status: 403 }
      );
    }

    // Role check
    if (session.role === "class_rep") {
      const rep = findClassRepByEmail(session.email);
      if (!rep) {
        return NextResponse.json({ error: "Representative profile not found" }, { status: 404 });
      }
      // Must match the representative's exact class team and assigned sport.
      if (!["m", "f"].some((gender) => teamId === `${rep.classId}-${gender}`)) {
        return NextResponse.json(
          { error: "You can only manage squads for your assigned class" },
          { status: 403 }
        );
      }
      if (rep.sportIds.length > 0 && !rep.sportIds.includes(sportId)) {
        return NextResponse.json(
          { error: "You can only manage sports assigned to your representative account." },
          { status: 403 },
        );
      }
    } else if (session.role !== "admin") {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const squad = addOrUpdateSquad({
      teamId,
      sportId,
      captain,
      captainPhone,
      viceCaptain,
      viceCaptainPhone,
      manager,
      players,
    });

    return NextResponse.json({ success: true, squad });
  } catch (err: unknown) {
    return NextResponse.json({ error: err instanceof Error ? err.message : "Failed to update squad" }, { status: 500 });
  }
}
