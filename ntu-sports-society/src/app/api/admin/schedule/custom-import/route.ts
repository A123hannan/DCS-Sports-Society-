import { NextRequest, NextResponse } from "next/server";
import { hasValidAdminSession } from "@/lib/admin-session";
import { getClassPoolAsync } from "@/lib/class-pool-store";
import { parseSchedule3Pdf } from "@/lib/scheduler/schedule3";
import {
  getCustomScheduleTemplatesAsync,
  saveCustomScheduleTemplatesAsync,
  type CustomScheduleTemplate,
} from "@/lib/custom-schedule-store";
import { getActiveTournament, getAllTournamentsAsync } from "@/lib/tournament-store";

export const runtime = "nodejs";

export async function GET(req: NextRequest) {
  if (!hasValidAdminSession(req)) {
    return NextResponse.json({ error: "Administrator access required." }, { status: 401 });
  }
  const templates = await getCustomScheduleTemplatesAsync();
  return NextResponse.json({ ok: true, templates });
}

export async function DELETE(req: NextRequest) {
  try {
    if (!hasValidAdminSession(req)) {
      return NextResponse.json({ error: "Administrator access required." }, { status: 401 });
    }
    const { searchParams } = req.nextUrl;
    const id = searchParams.get("id");
    if (!id) {
      return NextResponse.json({ error: "Template id is required." }, { status: 400 });
    }
    const templates = await getCustomScheduleTemplatesAsync();
    await saveCustomScheduleTemplatesAsync(templates.filter((entry) => entry.id !== id));
    return NextResponse.json({ ok: true });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Could not remove template." },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    if (!hasValidAdminSession(req)) {
      return NextResponse.json({ error: "Administrator access required." }, { status: 401 });
    }

    const formData = await req.formData();
    const file = formData.get("file");
    const sportId = String(formData.get("sportId") ?? "");
    const gender = String(formData.get("gender") ?? "");
    if (!(file instanceof File)) {
      return NextResponse.json({ error: "Choose a PDF schedule to upload." }, { status: 400 });
    }
    if (!["male", "female"].includes(gender)) {
      return NextResponse.json({ error: "Choose male or female for the uploaded sport." }, { status: 400 });
    }
    if (file.type !== "application/pdf" && !file.name.toLowerCase().endsWith(".pdf")) {
      return NextResponse.json({ error: "Only PDF schedule files are supported." }, { status: 415 });
    }
    if (file.size < 1 || file.size > 20 * 1024 * 1024) {
      return NextResponse.json({ error: "PDF must be between 1 byte and 20 MB." }, { status: 413 });
    }

    await getAllTournamentsAsync();
    const tournament = getActiveTournament();
    if (!tournament) {
      return NextResponse.json({ error: "Create and activate a tournament first." }, { status: 409 });
    }
    const sport = tournament.sports.find((entry) => entry.sportId === sportId);
    if (!sport) {
      return NextResponse.json({ error: "The selected sport is not configured." }, { status: 400 });
    }

    const bytes = Buffer.from(await file.arrayBuffer());
    const classPool = await getClassPoolAsync();
    const parsed = await parseSchedule3Pdf(
      bytes,
      sportId,
      gender as "male" | "female",
      classPool,
      sport
    );

    const templates = await getCustomScheduleTemplatesAsync();
    const template: CustomScheduleTemplate = {
      id: `${sportId}-${gender}`,
      sportId,
      gender: gender as "male" | "female",
      fileName: file.name,
      matchDurationMinutes: parsed.matchDurationMinutes,
      slotMinutes: parsed.slotMinutes,
      tournamentDays: parsed.tournamentDays,
      matches: parsed.matches,
      uploadedAt: new Date().toISOString(),
    };
    await saveCustomScheduleTemplatesAsync([
      ...templates.filter((entry) => entry.id !== template.id),
      template,
    ]);

    return NextResponse.json({
      ok: true,
      template,
      matchCount: parsed.matches.length,
      tournamentDays: parsed.tournamentDays,
    });
  } catch (error) {
    console.error("Custom schedule PDF import failed:", error);
    const message = error instanceof Error ? error.message : String(error);
    const parserError =
      /Object\.defineProperty|pdf-parse|PDF parser runtime error/i.test(message)
        ? `The PDF could not be parsed by the server. Try re-exporting the PDF or use a text-based PDF. Details: ${message}`
        : message;
    return NextResponse.json(
      { error: parserError || "Could not import the PDF schedule." },
      { status: 500 }
    );
  }
}
