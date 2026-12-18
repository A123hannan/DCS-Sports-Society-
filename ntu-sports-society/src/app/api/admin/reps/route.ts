import { NextRequest, NextResponse } from "next/server";
import {
  getClassRepsAsync,
  createClassRepAsync,
  updateClassRepAsync,
  deleteClassRepAsync,
} from "@/lib/class-reps-store";
import { PersistenceUnavailableError } from "@/lib/content-store";

export async function GET() {
  try {
    const reps = await getClassRepsAsync(true);
    return NextResponse.json(
      { reps },
      { headers: { "Cache-Control": "no-store, max-age=0" } }
    );
  } catch (err: unknown) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to load class reps" },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    if (!body.name || !body.classId) {
      return NextResponse.json(
        { error: "Representative name and class are required" },
        { status: 400 }
      );
    }

    const rep = await createClassRepAsync({
      name: body.name.trim(),
      classId: body.classId.trim(),
      sportIds: body.sportIds || [],
      email: body.email,
      password: body.password,
    });
    return NextResponse.json({ rep });
  } catch (err: unknown) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to create class rep" },
      { status: err instanceof PersistenceUnavailableError ? 503 : 500 }
    );
  }
}

export async function PUT(req: NextRequest) {
  try {
    const body = await req.json();
    const { id, ...rest } = body;
    if (!id) {
      return NextResponse.json({ error: "Representative ID required" }, { status: 400 });
    }
    const updated = await updateClassRepAsync(id, rest);
    if (!updated) {
      return NextResponse.json({ error: "Representative not found" }, { status: 404 });
    }
    return NextResponse.json({ rep: updated });
  } catch (err: unknown) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to update class rep" },
      { status: err instanceof PersistenceUnavailableError ? 503 : 500 }
    );
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const { id } = await req.json();
    if (!id) {
      return NextResponse.json({ error: "Representative ID required" }, { status: 400 });
    }
    const success = await deleteClassRepAsync(id);
    if (!success) {
      return NextResponse.json({ error: "Representative not found" }, { status: 404 });
    }
    return NextResponse.json({ success: true });
  } catch (err: unknown) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to delete class rep" },
      { status: err instanceof PersistenceUnavailableError ? 503 : 500 }
    );
  }
}
