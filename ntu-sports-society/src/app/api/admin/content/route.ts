import { NextRequest, NextResponse } from "next/server";
import {
  loadPortalContent,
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
  updateTournamentConfig,
  TournamentConfigUpdateSchema,
  addChampion,
  updateChampion,
  deleteChampion,
} from "@/lib/content-store";
import { getScheduleFingerprint, isScheduleGenerated } from "@/lib/schedule-store";
import { invalidateStoredSchedule, resetMatchProgressForLaunch } from "@/lib/match-store";

export async function GET() {
  try {
    const data = loadPortalContent();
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
              ...(current.status === "live" ? { status: "upcoming" as const } : {}),
            }
          : result.data;
        if (scheduleChanged) {
          invalidateStoredSchedule();
        }
        const updated = updateTournamentConfig(updates);
        if (current.status !== "live" && updated.status === "live") {
          resetMatchProgressForLaunch();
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
        return NextResponse.json({ ok: true, item: created });
      }
      if (action === "update") {
        const updated = updateRule(data.id, data);
        return NextResponse.json({ ok: true, item: updated });
      }
      if (action === "delete") {
        const deleted = deleteRule(data.id);
        return NextResponse.json({ ok: true, deleted });
      }
    }

    // ── Announcements ──
    if (section === "announcements") {
      if (action === "create") {
        const created = addAnnouncement(data);
        return NextResponse.json({ ok: true, item: created });
      }
      if (action === "update") {
        const updated = updateAnnouncement(data.id, data);
        return NextResponse.json({ ok: true, item: updated });
      }
      if (action === "delete") {
        const deleted = deleteAnnouncement(data.id);
        return NextResponse.json({ ok: true, deleted });
      }
    }

    // ── Committee ──
    if (section === "committee") {
      if (action === "create") {
        const created = addCommitteeMember(data);
        return NextResponse.json({ ok: true, item: created });
      }
      if (action === "update") {
        const updated = updateCommitteeMember(data.id, data);
        return NextResponse.json({ ok: true, item: updated });
      }
      if (action === "delete") {
        const deleted = deleteCommitteeMember(data.id);
        return NextResponse.json({ ok: true, deleted });
      }
    }

    // ── Contact Details ──
    if (section === "contact") {
      if (action === "update") {
        const updated = updateContactDetails(data);
        return NextResponse.json({ ok: true, contact: updated });
      }
    }

    // ── Gallery ──
    if (section === "gallery") {
      if (action === "create") {
        const created = addGalleryItem(data);
        return NextResponse.json({ ok: true, item: created });
      }
      if (action === "delete") {
        const deleted = deleteGalleryItem(data.id);
        return NextResponse.json({ ok: true, deleted });
      }
    }

    // ── Champions / Hall of Fame ──
    if (section === "champions") {
      if (action === "create") {
        const created = addChampion(data);
        return NextResponse.json({ ok: true, item: created });
      }
      if (action === "update") {
        const updated = updateChampion(data.id, data);
        return NextResponse.json({ ok: true, item: updated });
      }
      if (action === "delete") {
        const deleted = deleteChampion(data.id);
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
