import { NextRequest, NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { CommitteeMemberSchema as StoredCommitteeMemberSchema } from "@/lib/schemas";
import {
  loadPortalContentAsync,
  addRuleAsync,
  updateRuleAsync,
  deleteRuleAsync,
  addAnnouncementAsync,
  updateAnnouncementAsync,
  deleteAnnouncementAsync,
  addCommitteeMemberAsync,
  updateCommitteeMemberAsync,
  deleteCommitteeMemberAsync,
  updateContactDetailsAsync,
  addGalleryItemAsync,
  deleteGalleryItemAsync,
  updateTournamentConfigAsync,
  TournamentConfigUpdateSchema,
  addChampionAsync,
  updateChampionAsync,
  deleteChampionAsync,
  PersistenceUnavailableError,
} from "@/lib/content-store";
import {
  getScheduleFingerprint,
  getStoredMatchesAsync,
  getStoredMatchesRaw,
  isScheduleGenerated,
} from "@/lib/schedule-store";
import {
  invalidateStoredScheduleAsync,
  resetMatchProgressForLaunchAsync,
} from "@/lib/match-store";
import { getClassPoolAsync } from "@/lib/class-pool-store";
import { syncTournamentFromConfigAsync } from "@/lib/tournament-store";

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
    revalidatePath("/");
    revalidatePath("/champions");
    revalidatePath("/about");
    revalidatePath("/rules");
    revalidatePath("/gallery");
  } catch {
    // Ignore outside Next.js request lifecycle
  }
}

export async function GET() {
  try {
    const data = await loadPortalContentAsync(true);
    return NextResponse.json(
      { ok: true, data },
      { headers: { "Cache-Control": "no-store, max-age=0" } }
    );
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to load content" },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const loadedPortal = await loadPortalContentAsync(true);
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
        const current = loadedPortal.tournament;
        // Compare the canonical schedule fingerprint rather than raw JSON.
        // Admin form payloads can reorder timing object keys or day entries;
        // raw JSON comparison would incorrectly invalidate a valid generated draft.
        const proposedTournament = { ...current, ...result.data };
        const scheduleChanged =
          getScheduleFingerprint(proposedTournament) !==
          getScheduleFingerprint(current);

        if (result.data.scheduleLaunchAt || result.data.status === "live") {
          // Publishing must check the latest persisted schedule, not a warm
          // in-memory snapshot that may belong to an earlier generation.
          await getStoredMatchesAsync(true);
        }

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

        // If the admin changed the dates or daily time windows in the same
        // save as "Go Live", save those settings first and keep this tournament
        // in its current non-live state. The old fixtures are no longer valid
        // for the new calendar, so they must be regenerated before publishing.
        const publishingWithChangedSchedule =
          scheduleChanged && result.data.status === "live";

        if (result.data.status === "live") {
          // Launch Now publishes the schedule the admin has already generated.
          // Do not reject a valid saved draft because its legacy fingerprint is
          // missing or differs in metadata; require actual persisted fixtures.
          const draftMatches = getStoredMatchesRaw();
          if (draftMatches.length === 0) {
            return NextResponse.json(
              {
                error: "No generated draft fixtures were found. Generate the schedule once, then click Launch Now.",
                code: "SCHEDULE_DRAFT_EMPTY",
              },
              { status: 409 }
            );
          }
        }

        const updates = scheduleChanged
          ? {
            ...result.data,
            scheduleLaunchAt: "",
            ...(current.status === "live" || publishingWithChangedSchedule
              ? { status: "upcoming" as const }
              : {}),
          }
          : result.data;
        if (scheduleChanged) {
          await invalidateStoredScheduleAsync();
        }
        const updated = await updateTournamentConfigAsync(updates);
        const classPool = await getClassPoolAsync();
        await syncTournamentFromConfigAsync(
          updated,
          classPool.map((entry) => entry.id)
        );
        if (current.status !== "live" && updated.status === "live") {
          await resetMatchProgressForLaunchAsync();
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
        const created = await addRuleAsync(data);
        safeRevalidateLayout();
        return NextResponse.json({ ok: true, item: created });
      }
      if (action === "update") {
        const updated = await updateRuleAsync(data.id, data);
        safeRevalidateLayout();
        return NextResponse.json({ ok: true, item: updated });
      }
      if (action === "delete") {
        const deleted = await deleteRuleAsync(data.id);
        safeRevalidateLayout();
        return NextResponse.json({ ok: true, deleted });
      }
    }

    // ── Announcements ──
    if (section === "announcements") {
      if (action === "create") {
        const created = await addAnnouncementAsync(data);
        safeRevalidateLayout();
        return NextResponse.json({ ok: true, item: created });
      }
      if (action === "update") {
        const updated = await updateAnnouncementAsync(data.id, data);
        safeRevalidateLayout();
        return NextResponse.json({ ok: true, item: updated });
      }
      if (action === "delete") {
        const deleted = await deleteAnnouncementAsync(data.id);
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
        const created = await addCommitteeMemberAsync(parsed.data);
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
        const updated = await updateCommitteeMemberAsync(id, updates);
        if (!updated) {
          return NextResponse.json({ error: "Committee member not found." }, { status: 404 });
        }
        safeRevalidateLayout();
        return NextResponse.json({ ok: true, item: updated });
      }
      if (action === "delete") {
        const deleted = await deleteCommitteeMemberAsync(data.id);
        safeRevalidateLayout();
        return NextResponse.json({ ok: true, deleted });
      }
    }

    // ── Contact Details ──
    if (section === "contact") {
      if (action === "update") {
        const updated = await updateContactDetailsAsync(data);
        safeRevalidateLayout();
        return NextResponse.json({ ok: true, contact: updated });
      }
    }

    // ── Gallery ──
    if (section === "gallery") {
      if (action === "create") {
        const created = await addGalleryItemAsync(data);
        safeRevalidateLayout();
        return NextResponse.json({ ok: true, item: created });
      }
      if (action === "delete") {
        const deleted = await deleteGalleryItemAsync(data.id);
        safeRevalidateLayout();
        return NextResponse.json({ ok: true, deleted });
      }
    }

    // ── Champions / Hall of Fame ──
    if (section === "champions") {
      if (action === "create") {
        const created = await addChampionAsync({
          year: Number(data.year) || 2025,
          sportId: String(data.sportId || "cricket"),
          gender: data.gender === "female" ? "female" : "male",
          championClassId: String(data.championClassId || "").trim(),
          runnerUpClassId: data.runnerUpClassId ? String(data.runnerUpClassId).trim() : undefined,
          scoreSummary: data.scoreSummary ? String(data.scoreSummary).trim() : undefined,
          notes: data.notes ? String(data.notes).trim() : undefined,
          photoUrl: typeof data.photoUrl === "string" && data.photoUrl.trim() ? data.photoUrl.trim() : undefined,
        });
        safeRevalidateLayout();
        return NextResponse.json({ ok: true, item: created });
      }
      if (action === "update") {
        const updated = await updateChampionAsync(data.id, {
          ...data,
          photoUrl: typeof data.photoUrl === "string" && data.photoUrl.trim() ? data.photoUrl.trim() : undefined,
        });
        if (!updated) {
          return NextResponse.json({ error: "Champion record not found." }, { status: 404 });
        }
        safeRevalidateLayout();
        return NextResponse.json({ ok: true, item: updated });
      }
      if (action === "delete") {
        const deleted = await deleteChampionAsync(data.id);
        if (!deleted) {
          return NextResponse.json({ error: "Champion record not found." }, { status: 404 });
        }
        safeRevalidateLayout();
        return NextResponse.json({ ok: true, deleted });
      }
    }

    return NextResponse.json({ error: "Invalid section or action" }, { status: 400 });
  } catch (err) {
    if (err instanceof PersistenceUnavailableError) {
      return NextResponse.json({ error: err.message }, { status: 503 });
    }
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Content update failed" },
      { status: 500 }
    );
  }
}
