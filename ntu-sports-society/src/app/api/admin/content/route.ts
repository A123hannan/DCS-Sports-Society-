import { NextRequest, NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { CommitteeMemberSchema as StoredCommitteeMemberSchema } from "@/lib/schemas";
import {
  loadPortalContent,
  loadPortalContentAsync,
  addRule,
  updateRule,
  deleteRule,
  addAnnouncement,
  updateAnnouncement,
  deleteAnnouncement,
  addCommitteeMember,
  updateCommitteeMember,
  deleteCommitteeMember,
  updateContactDetails,
  addGalleryItem,
  deleteGalleryItem,
  updateTournamentConfigAsync,
  TournamentConfigUpdateSchema,
  addChampion,
  updateChampion,
  deleteChampion,
} from "@/lib/content-store";
import { getScheduleFingerprint, isScheduleGenerated } from "@/lib/schedule-store";
import { invalidateStoredSchedule, resetMatchProgressForLaunch } from "@/lib/match-store";
import { getClassPool } from "@/lib/class-pool-store";
import { syncTournamentFromConfig } from "@/lib/tournament-store";

const CommitteeMemberInputSchema = StoredCommitteeMemberSchema.extend({
  id: z.string().min(1).optional(),
  name: z.string().trim().min(1).max(100),
  role: z.string().trim().min(1).max(120),
  image: z.string().trim().min(1).max(2048),
  phone: z.string().trim().min(3).max(40).regex(/^[+()\d][\d\s()+-]{2,39}$/, "Enter a valid phone number."),
  email: z.string().trim().email().max(254),
  department: z.string().trim().max(120).optional(),
});

function safeRevalidateLayout() {
  try {
    revalidatePath("/", "layout");
  } catch {
    // Ignore outside Next.js request lifecycle
  }
}

export async function GET() {
  try {
    const data = await loadPortalContentAsync();
    return NextResponse.json({ ok: true, data });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to load content" },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    await loadPortalContentAsync();
    const body = await req.json();
    const { section, action, data } = body;

    if (!section || !action) {
      return NextResponse.json({ error: "Missing section or action" }, { status: 400 });
    }

    // ── Tournament Config ──
    if (section === "tournament") {
      if (action === "update") {
        const result = TournamentConfigUpdateSchema.safeParse(data);
        if (!result.success) {
          return NextResponse.json(
            {
              error: result.error.issues.map((issue) => issue.message).join(" "),
            },
            { status: 400 }
          );
        }
        const current = loadPortalContent().tournament;
        const scheduleChanged =
          (result.data.days !== undefined && result.data.days !== current.days) ||
          (result.data.startDate !== undefined && result.data.startDate !== current.startDate) ||
          (result.data.dayTimings !== undefined &&
            JSON.stringify(result.data.dayTimings) !== JSON.stringify(current.dayTimings));

        if (result.data.scheduleLaunchAt) {
          if ((result.data.status ?? current.status) !== "upcoming") {
            return NextResponse.json(
              { error: "Schedule a launch only while the tournament is upcoming." },
              { status: 409 }
            );
          }
          if (
            result.data.scheduleLaunchAt !== current.scheduleLaunchAt &&
            Date.parse(`${result.data.scheduleLaunchAt}:00+05:00`) <= Date.now()
          ) {
            return NextResponse.json(
              { error: "Choose a future launch time in Pakistan time." },
              { status: 400 }
            );
          }
          if (!isScheduleGenerated(getScheduleFingerprint(current))) {
            return NextResponse.json(
              { error: "Generate and validate the tournament schedule before scheduling its launch." },
              { status: 409 }
            );
          }
        }

        if (
          result.data.status === "live" &&
          !isScheduleGenerated(getScheduleFingerprint(current))
        ) {
          return NextResponse.json(
            { error: "Generate and validate the tournament schedule before publishing it live." },
            { status: 409 }
          );
        }

        if (scheduleChanged && result.data.status === "live") {
          return NextResponse.json(
            { error: "Save the new tournament days and times, regenerate the schedule, then publish it live." },
            { status: 409 }
          );
        }

        const updates = scheduleChanged
          ? {
              ...result.data,
              scheduleLaunchAt: "",
              ...(current.status === "live" ? { status: "upcoming" as const } : {}),
            }
          : result.data;
        if (scheduleChanged) {
          invalidateStoredSchedule();
        }
        const updated = await updateTournamentConfigAsync(updates);
        syncTournamentFromConfig(updated, getClassPool().map((entry) => entry.id));
        if (current.status !== "live" && updated.status === "live") {
          resetMatchProgressForLaunch();
        }
        try {
          revalidatePath("/", "layout");
        } catch {
          // Ignore outside Next.js request lifecycle
        }
        return NextResponse.json({
          ok: true,
          tournament: updated,
          scheduleInvalidated: scheduleChanged,
        });
      }
    }

    // ── Rules ──
    if (section === "rules") {
      if (action === "create") {
        const created = addRule(data);
        safeRevalidateLayout();
        return NextResponse.json({ ok: true, item: created });
      }
      if (action === "update") {
        const updated = updateRule(data.id, data);
        safeRevalidateLayout();
        return NextResponse.json({ ok: true, item: updated });
      }
      if (action === "delete") {
        const deleted = deleteRule(data.id);
        safeRevalidateLayout();
        return NextResponse.json({ ok: true, deleted });
      }
    }

    // ── Announcements ──
    if (section === "announcements") {
      if (action === "create") {
        const created = addAnnouncement(data);
        safeRevalidateLayout();
        return NextResponse.json({ ok: true, item: created });
      }
      if (action === "update") {
        const updated = updateAnnouncement(data.id, data);
        safeRevalidateLayout();
        return NextResponse.json({ ok: true, item: updated });
      }
      if (action === "delete") {
        const deleted = deleteAnnouncement(data.id);
        safeRevalidateLayout();
        return NextResponse.json({ ok: true, deleted });
      }
    }

    // ── Committee ──
    if (section === "committee") {
      if (action === "create") {
        const parsed = CommitteeMemberInputSchema.omit({ id: true }).safeParse(data);
        if (!parsed.success) {
          return NextResponse.json(
            { error: parsed.error.issues.map((issue) => issue.message).join(" ") },
            { status: 400 }
          );
        }
        const created = addCommitteeMember(parsed.data);
        safeRevalidateLayout();
        return NextResponse.json({ ok: true, item: created });
      }
      if (action === "update") {
        const parsed = CommitteeMemberInputSchema.safeParse(data);
        if (!parsed.success) {
          return NextResponse.json(
            { error: parsed.error.issues.map((issue) => issue.message).join(" ") },
            { status: 400 }
          );
        }
        const { id, ...updates } = parsed.data;
        if (!id) {
          return NextResponse.json({ error: "Committee member ID is required." }, { status: 400 });
        }
        const updated = updateCommitteeMember(id, updates);
        if (!updated) {
          return NextResponse.json({ error: "Committee member not found." }, { status: 404 });
        }
        safeRevalidateLayout();
        return NextResponse.json({ ok: true, item: updated });
      }
      if (action === "delete") {
        const deleted = deleteCommitteeMember(data.id);
        safeRevalidateLayout();
        return NextResponse.json({ ok: true, deleted });
      }
    }

    // ── Contact Details ──
    if (section === "contact") {
      if (action === "update") {
        const updated = updateContactDetails(data);
        safeRevalidateLayout();
        return NextResponse.json({ ok: true, contact: updated });
      }
    }

    // ── Gallery ──
    if (section === "gallery") {
      if (action === "create") {
        const created = addGalleryItem(data);
        safeRevalidateLayout();
        return NextResponse.json({ ok: true, item: created });
      }
      if (action === "delete") {
        const deleted = deleteGalleryItem(data.id);
        safeRevalidateLayout();
        return NextResponse.json({ ok: true, deleted });
      }
    }

    // ── Champions / Hall of Fame ──
    if (section === "champions") {
      if (action === "create") {
        const created = addChampion(data);
        safeRevalidateLayout();
        return NextResponse.json({ ok: true, item: created });
      }
      if (action === "update") {
        const updated = updateChampion(data.id, data);
        safeRevalidateLayout();
        return NextResponse.json({ ok: true, item: updated });
      }
      if (action === "delete") {
        const deleted = deleteChampion(data.id);
        safeRevalidateLayout();
        return NextResponse.json({ ok: true, deleted });
      }
    }

    return NextResponse.json({ error: "Invalid section or action" }, { status: 400 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Content update failed" },
      { status: 500 }
    );
  }
}
