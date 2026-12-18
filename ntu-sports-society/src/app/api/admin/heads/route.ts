import { NextRequest, NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getSports } from "@/lib/data";
import { hasValidAdminSession } from "@/lib/admin-session";
import { PersistenceUnavailableError } from "@/lib/content-store";
import * as headsStore from "@/lib/heads-store";

const HeadInputSchema = z.object({
  name: z.string().trim().min(1).max(100),
  sportId: z.string().min(1),
  designation: z.string().trim().min(1).max(120),
  image: z.string().trim().min(1).max(2048),
  phone: z.string().trim().min(3).max(40).regex(/^[+()\d][\d\s()+-]{2,39}$/, "Enter a valid phone number."),
  contactEmail: z.string().trim().email().max(254),
});

const HeadUpdateSchema = HeadInputSchema.extend({ id: z.string().min(1) });

function adminHead(head: ReturnType<typeof headsStore.getAllHeads>[number], includePassword = false) {
  return {
    id: head.id,
    name: head.name,
    sportId: head.sportId,
    designation: head.designation,
    image: head.image,
    phone: head.phone,
    contactEmail: head.contactEmail,
    email: head.email,
    ...(includePassword ? { password: head.password } : {}),
    createdAt: head.createdAt,
  };
}

export async function GET(req: NextRequest) {
  if (!hasValidAdminSession(req)) {
    return NextResponse.json({ error: "Valid administrator authentication required." }, { status: 403 });
  }
  try {
    const heads = Object.prototype.hasOwnProperty.call(headsStore, "getAllHeadsAsync")
      ? await headsStore.getAllHeadsAsync(true)
      : headsStore.getAllHeads();
    return NextResponse.json(
      { ok: true, heads: heads.map((head) => adminHead(head, true)) },
      { headers: { "Cache-Control": "private, no-store" } },
    );
  } catch (error) {
    console.error("Could not load sports heads:", error);
    return NextResponse.json({ error: "Could not load sports heads." }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  if (!hasValidAdminSession(req)) {
    return NextResponse.json({ error: "Valid administrator authentication required." }, { status: 403 });
  }
  try {
    const parsed = HeadInputSchema.safeParse(await req.json());
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues.map((issue) => issue.message).join(" ") },
        { status: 400 },
      );
    }
    if (!getSports().some((sport) => sport.id === parsed.data.sportId)) {
      return NextResponse.json({ error: "Choose a supported sport." }, { status: 400 });
    }

    const { head, credentials } = Object.prototype.hasOwnProperty.call(headsStore, "createHeadAsync")
      ? await headsStore.createHeadAsync(parsed.data)
      : headsStore.createHead(parsed.data);
    try { revalidatePath("/", "layout"); revalidatePath("/about"); } catch {}
    return NextResponse.json({
      ok: true,
      head: adminHead(head),
      credentials: { name: head.name, sportId: head.sportId, ...credentials },
    }, { status: 201 });
  } catch (error) {
    console.error("Could not create sports head:", error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Could not create sports head." },
      { status: error instanceof PersistenceUnavailableError ? 503 : 500 },
    );
  }
}

export async function PUT(req: NextRequest) {
  if (!hasValidAdminSession(req)) {
    return NextResponse.json({ error: "Valid administrator authentication required." }, { status: 403 });
  }
  try {
    const parsed = HeadUpdateSchema.safeParse(await req.json());
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues.map((issue) => issue.message).join(" ") },
        { status: 400 },
      );
    }
    const { id, ...updates } = parsed.data;
    if (!getSports().some((sport) => sport.id === updates.sportId)) {
      return NextResponse.json({ error: "Choose a supported sport." }, { status: 400 });
    }
    const head = Object.prototype.hasOwnProperty.call(headsStore, "updateHeadAsync")
      ? await headsStore.updateHeadAsync(id, updates)
      : headsStore.updateHead(id, updates);
    if (!head) return NextResponse.json({ error: "Sports head not found." }, { status: 404 });
    try { revalidatePath("/", "layout"); revalidatePath("/about"); } catch {}
    return NextResponse.json({ ok: true, head: adminHead(head) });
  } catch (error) {
    console.error("Could not update sports head:", error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Could not update sports head." },
      { status: error instanceof PersistenceUnavailableError ? 503 : 500 },
    );
  }
}

export async function DELETE(req: NextRequest) {
  if (!hasValidAdminSession(req)) {
    return NextResponse.json({ error: "Valid administrator authentication required." }, { status: 403 });
  }
  try {
    const id = req.nextUrl.searchParams.get("id");
    if (!id) return NextResponse.json({ error: "Sports head ID is required." }, { status: 400 });
    const deleted = Object.prototype.hasOwnProperty.call(headsStore, "deleteHeadAsync")
      ? await headsStore.deleteHeadAsync(id)
      : headsStore.deleteHead(id);
    if (!deleted) return NextResponse.json({ error: "Sports head not found." }, { status: 404 });
    try { revalidatePath("/", "layout"); revalidatePath("/about"); } catch {}
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("Could not delete sports head:", error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Could not delete sports head." },
      { status: error instanceof PersistenceUnavailableError ? 503 : 500 },
    );
  }
}
