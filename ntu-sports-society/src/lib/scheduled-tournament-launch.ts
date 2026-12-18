import {
  loadPortalContentAsync,
  updateTournamentConfigAsync,
} from "@/lib/content-store";
import * as classPoolStore from "@/lib/class-pool-store";
import * as matchStore from "@/lib/match-store";
import * as scheduleStore from "@/lib/schedule-store";
import * as tournamentStore from "@/lib/tournament-store";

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

  if (Object.prototype.hasOwnProperty.call(scheduleStore, "getStoredMatchesAsync")) {
    await scheduleStore.getStoredMatchesAsync();
  }
  if (!scheduleStore.isScheduleGenerated(scheduleStore.getScheduleFingerprint(tournament))) {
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
  const classPool = Object.prototype.hasOwnProperty.call(classPoolStore, "getClassPoolAsync")
    ? await classPoolStore.getClassPoolAsync()
    : classPoolStore.getClassPool();
  const classIds = classPool.map((entry) => entry.id);
  if (Object.prototype.hasOwnProperty.call(tournamentStore, "syncTournamentFromConfigAsync")) {
    await tournamentStore.syncTournamentFromConfigAsync(updated, classIds);
  } else {
    tournamentStore.syncTournamentFromConfig(updated, classIds);
  }
  if (Object.prototype.hasOwnProperty.call(matchStore, "resetMatchProgressForLaunchAsync")) {
    await matchStore.resetMatchProgressForLaunchAsync();
  } else {
    matchStore.resetMatchProgressForLaunch();
  }

  return { status: "live", launched: true };
}
