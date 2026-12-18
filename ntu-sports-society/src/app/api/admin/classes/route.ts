import { NextRequest, NextResponse } from "next/server";
import {
  getClassPoolAsync,
  addClassPoolEntryAsync,
  updateClassPoolEntryAsync,
  deleteClassPoolEntryAsync,
} from "@/lib/class-pool-store";
import { invalidateStoredScheduleAsync } from "@/lib/match-store";
import { PersistenceUnavailableError } from "@/lib/content-store";

export async function GET() {
  try {
    const classes = await getClassPoolAsync();
    return NextResponse.json({ classes });
  } catch (err: unknown) {
    return NextResponse.json({ error: err instanceof Error ? err.message : "Failed to load class pool" }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    if (!body.program || !body.semester || !body.section) {
      return NextResponse.json({ error: "Program, semester, and section are required" }, { status: 400 });
    }

    const program = String(body.program).toUpperCase().trim();
    const semester = Number(body.semester);
    const section = String(body.section).toUpperCase().trim();
    const id = body.id || `${program.toLowerCase()}-${semester}${section.toLowerCase()}`;
    const name = body.name || `${program} ${semester}${section}`;

    const entry = await addClassPoolEntryAsync({
      id,
      program,
      semester,
      section,
      name,
    });
    await invalidateStoredScheduleAsync(true);
    return NextResponse.json({ class: entry });
  } catch (err: unknown) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to add class to pool" },
      { status: err instanceof PersistenceUnavailableError ? 503 : 500 }
    );
  }
}

export async function PUT(req: NextRequest) {
  try {
    const body = await req.json();
    const { id, ...rest } = body;
    if (!id) {
      return NextResponse.json({ error: "Class ID required" }, { status: 400 });
    }
    const updated = await updateClassPoolEntryAsync(id, rest);
    if (!updated) {
      return NextResponse.json({ error: "Class not found in pool" }, { status: 404 });
    }
    await invalidateStoredScheduleAsync(true);
    return NextResponse.json({ class: updated });
  } catch (err: unknown) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to update class in pool" },
      { status: err instanceof PersistenceUnavailableError ? 503 : 500 }
    );
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const { id } = await req.json();
    if (!id) {
      return NextResponse.json({ error: "Class ID required" }, { status: 400 });
    }
    const success = await deleteClassPoolEntryAsync(id);
    if (!success) {
      return NextResponse.json({ error: "Class not found in pool" }, { status: 404 });
    }
    await invalidateStoredScheduleAsync(true);
    return NextResponse.json({ success: true });
  } catch (err: unknown) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to delete class from pool" },
      { status: err instanceof PersistenceUnavailableError ? 503 : 500 }
    );
  }
}
