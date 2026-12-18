import { NextRequest, NextResponse } from "next/server";
import { getAllUmpiresAsync, addUmpire, deleteUmpireAsync } from "@/lib/umpires-store";
import { PersistenceUnavailableError } from "@/lib/content-store";

export async function GET() {
  try {
    const umpires = await getAllUmpiresAsync(true);
    return NextResponse.json(
      { ok: true, umpires },
      { headers: { "Cache-Control": "no-store, max-age=0" } }
    );
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to load umpires" },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { name, role, phone, specialtySport, customEmail, customPassword } = body;

    if (!name || name.trim().length === 0) {
      return NextResponse.json({ error: "Umpire name is required" }, { status: 400 });
    }

    const umpire = await addUmpire({
      name,
      role,
      phone,
      specialtySport,
      customEmail,
      customPassword,
    });

    return NextResponse.json({
      ok: true,
      umpire,
      credentials: {
        name: umpire.name,
        email: umpire.email,
        password: umpire.password,
        role: umpire.role,
      },
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to create umpire" },
      { status: err instanceof PersistenceUnavailableError ? 503 : 500 }
    );
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const id = searchParams.get("id");
    if (!id) {
      return NextResponse.json({ error: "Missing umpire id" }, { status: 400 });
    }

    const success = await deleteUmpireAsync(id);
    return NextResponse.json({ ok: success });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to delete umpire" },
      { status: err instanceof PersistenceUnavailableError ? 503 : 500 }
    );
  }
}
