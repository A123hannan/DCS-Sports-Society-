import { NextRequest, NextResponse } from "next/server";
import {
  getClassPool,
  addClassPoolEntry,
  updateClassPoolEntry,
  deleteClassPoolEntry,
} from "@/lib/class-pool-store";
import { invalidateStoredSchedule } from "@/lib/match-store";

export async function GET() {
  try {
    const classes = getClassPool();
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

    const entry = addClassPoolEntry({
      id,
      program,
      semester,
      section,
      name,
    });
    invalidateStoredSchedule();
    return NextResponse.json({ class: entry });
  } catch (err: unknown) {
    return NextResponse.json({ error: err instanceof Error ? err.message : "Failed to add class to pool" }, { status: 500 });
  }
}

export async function PUT(req: NextRequest) {
  try {
    const body = await req.json();
    const { id, ...rest } = body;
    if (!id) {
      return NextResponse.json({ error: "Class ID required" }, { status: 400 });
    }
    const updated = updateClassPoolEntry(id, rest);
    if (!updated) {
      return NextResponse.json({ error: "Class not found in pool" }, { status: 404 });
    }
    invalidateStoredSchedule();
    return NextResponse.json({ class: updated });
  } catch (err: unknown) {
    return NextResponse.json({ error: err instanceof Error ? err.message : "Failed to update class in pool" }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const { id } = await req.json();
    if (!id) {
      return NextResponse.json({ error: "Class ID required" }, { status: 400 });
    }
    const success = deleteClassPoolEntry(id);
    if (!success) {
      return NextResponse.json({ error: "Class not found in pool" }, { status: 404 });
    }
    invalidateStoredSchedule();
    return NextResponse.json({ success: true });
  } catch (err: unknown) {
    return NextResponse.json({ error: err instanceof Error ? err.message : "Failed to delete class from pool" }, { status: 500 });
  }
}
