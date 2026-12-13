import {
  loadPortalContentAsync,
  updateTournamentConfigAsync,
} from "@/lib/content-store";
import { getClassPool } from "@/lib/class-pool-store";
import { resetMatchProgressForLaunch } from "@/lib/match-store";
import { getScheduleFingerprint, isScheduleGenerated } from "@/lib/schedule-store";
import { syncTournamentFromConfig } from "@/lib/tournament-store";

export interface ScheduledLaunchResult {
  status: "upcoming" | "live" | "completed";
  launched: boolean;
  pending?: boolean;
  error?: string;
}

export async function activateScheduledTournamentIfDue(
  now: number = Date.now()
): Promise<ScheduledLaunchResult> {
  const { tournament } = await loadPortalContentAsync();
  if (tournament.status === "live") {
    return { status: "live", launched: false };
  }
  if (tournament.status !== "upcoming" || !tournament.scheduleLaunchAt) {
    return { status: tournament.status, launched: false };
  }

  const launchAt = Date.parse(`${tournament.scheduleLaunchAt}:00+05:00`);
  if (!Number.isFinite(launchAt)) {
    return {
      status: "upcoming",
      launched: false,
      error: "The scheduled launch date and time is invalid.",
    };
  }
  if (launchAt > now) {
    return { status: "upcoming", launched: false, pending: true };
  }

  if (!isScheduleGenerated(getScheduleFingerprint(tournament))) {
    return {
      status: "upcoming",
      launched: false,
      error: "Generate and validate the tournament schedule before it can launch.",
    };
  }

  const updated = await updateTournamentConfigAsync({
    status: "live",
    scheduleLaunchAt: "",
  });
  syncTournamentFromConfig(updated, getClassPool().map((entry) => entry.id));
  resetMatchProgressForLaunch();

  return { status: "live", launched: true };
}
