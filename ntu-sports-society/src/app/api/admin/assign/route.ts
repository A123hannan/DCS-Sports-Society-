import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import {
  getAllEnrichedMatches,
  hydrateMatchStoreFromSupabase,
  isMatchLocked,
  setMatchAssignmentsAsync,
  unassignMatchAsync,
} from "@/lib/match-store";
import { hasValidAdminSession } from "@/lib/admin-session";
import { PersistenceUnavailableError } from "@/lib/content-store";
import { getAllUmpiresAsync } from "@/lib/umpires-store";
import { getStoredMatchesAsync } from "@/lib/schedule-store";

const AssignmentSchema = z.object({
  matchId: z.string().trim().min(1).optional(),
  matchIds: z.array(z.string().trim().min(1)).min(1).max(500).optional(),
  umpireId: z.string().trim().min(1).optional(),
  task: z.string().trim().max(200).optional(),
  rules: z.string().trim().max(2000).optional(),
  action: z.literal("unassign").optional(),
}).refine((value) => Boolean(value.matchId || value.matchIds?.length), {
  message: "Select at least one match.",
});

async function getScheduledMatchIds(matchIds: string[]) {
  const schedule = await getStoredMatchesAsync(true);
  const matches = getAllEnrichedMatches(true, schedule?.length ? schedule : undefined);
  const byId = new Map(matches.map((match) => [match.id, match]));
  const missing = matchIds.find((matchId) => !byId.has(matchId));
  if (missing) {
    return { error: "One or more selected matches could not be found.", status: 404 as const };
  }
  const locked = matchIds.find(
    (matchId) => byId.get(matchId)?.status !== "scheduled" || isMatchLocked(matchId)
  );
  if (locked) {
    return {
      error: "Umpires cannot be changed after a match has started or finished.",
      status: 409 as const,
    };
  }
  return { matches };
}

export async function POST(req: NextRequest) {
  try {
    if (!hasValidAdminSession(req)) {
      return NextResponse.json({ error: "Administrator access required." }, { status: 401 });
    }
    await hydrateMatchStoreFromSupabase(true);
    const parsed = AssignmentSchema.safeParse(await req.json());
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues.map((issue) => issue.message).join(" ") },
        { status: 400 }
      );
    }
    const data = parsed.data;
    const matchIds = [...new Set(data.matchIds ?? (data.matchId ? [data.matchId] : []))];
    const scheduled = await getScheduledMatchIds(matchIds);
    if ("error" in scheduled) {
      return NextResponse.json({ error: scheduled.error }, { status: scheduled.status });
    }

    if (data.action === "unassign") {
      let unassigned = 0;
      for (const matchId of matchIds) {
        if (await unassignMatchAsync(matchId)) unassigned++;
      }
      return NextResponse.json({ ok: true, unassigned });
    }

    if (!data.umpireId) {
      return NextResponse.json({ error: "Select an umpire." }, { status: 400 });
    }
    const umpire = (await getAllUmpiresAsync(true)).find((item) => item.id === data.umpireId);
    if (!umpire) {
      return NextResponse.json({ error: "The selected umpire could not be found." }, { status: 404 });
    }
    const specialty = (umpire.specialtySport ?? "All Sports").trim().toLowerCase();
    const incompatibleMatch = scheduled.matches.find((match) => {
      const sportName = match.sportName.toLowerCase();
      return specialty !== "all sports" && specialty !== match.sportId.toLowerCase() && specialty !== sportName;
    });
    if (incompatibleMatch) {
      return NextResponse.json(
        { error: `${umpire.name} is not registered for ${incompatibleMatch.sportName}. Select a compatible umpire or choose only matches for their sport.` },
        { status: 400 }
      );
    }

    const assignments = await setMatchAssignmentsAsync(matchIds, {
      umpireId: umpire.id,
      umpireName: umpire.name,
      umpireEmail: umpire.email,
      task: data.task || "Match Umpire & Live Scorer",
      rules: data.rules || "Standard DCS Sports Gala Rules apply. Duration strictly enforced.",
    });

    return NextResponse.json({ ok: true, assignments, count: assignments.length });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Assignment failed" },
      { status: err instanceof PersistenceUnavailableError ? 503 : 500 }
    );
  }
}

export async function DELETE(req: NextRequest) {
  try {
    if (!hasValidAdminSession(req)) {
      return NextResponse.json({ error: "Administrator access required." }, { status: 401 });
    }
    await hydrateMatchStoreFromSupabase(true);
    const { searchParams } = new URL(req.url);
    const matchId = searchParams.get("matchId");

    if (!matchId) {
      return NextResponse.json({ error: "Missing matchId" }, { status: 400 });
    }

    const scheduled = await getScheduledMatchIds([matchId]);
    if ("error" in scheduled) {
      return NextResponse.json({ error: scheduled.error }, { status: scheduled.status });
    }
    const removed = await unassignMatchAsync(matchId);
    return NextResponse.json({ ok: true, unassigned: removed });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Unassign failed" },
      { status: err instanceof PersistenceUnavailableError ? 503 : 500 }
    );
  }
}
