import type { Match, PlacementLogEntry } from "../types";
import { abs } from "./constraints";
import type { Schedule } from "./plan";

export interface DynamicResolutionResult {
  match: Match;
  logEntry: PlacementLogEntry;
  placed: boolean;
  deltaMinutes: number;
}

/**
 * Resolves and places a match dynamically when both teams become known.
 * Follows README section 3.2:
 * "Dynamic schedule: Round 1 is concrete from the start. Every later match keeps only
 * a planned slot until both teams are known; then it is placed in the earliest slot
 * that is not earlier than the plan and satisfies every rule."
 */
export function resolveMatchSlot(
  schedule: Schedule,
  targetMatchId: string
): DynamicResolutionResult | null {
  const match = schedule.byId.get(targetMatchId);
  if (!match) return null;
  if (!match.home || !match.away) return null;

  const planned = match.planned ?? {
    day: match.day || 1,
    start: match.start || schedule.config.dayStart,
    venueId: match.venueId || "",
  };

  const plannedAbs = abs(planned.day, planned.start);
  const feederEndAbs = schedule.feederEnd(match);
  const notBefore = Math.max(plannedAbs, feederEndAbs);
  const isFinal = match.round === match.rounds - 1;
  const latestDay =
    isFinal || schedule.config.days <= 5
      ? schedule.config.days
      : schedule.config.days - 1;

  const slot = schedule.findEarliestSlot(match, notBefore, latestDay, planned.day);
  if (!slot) {
    return null;
  }

  const slotAbs = abs(slot.day, slot.start);
  const deltaMinutes = slotAbs - plannedAbs;

  schedule.setSlot(match, slot.day, slot.start, slot.venueId);
  match.provisional = false;

  const logEntry: PlacementLogEntry = {
    id: `log-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
    matchId: match.id,
    sportId: match.sportId,
    gender: match.gender,
    roundName: match.roundName,
    teams: `${match.home} vs ${match.away}`,
    fromDay: planned.day,
    fromStart: planned.start,
    toDay: slot.day,
    toStart: slot.start,
    venueId: slot.venueId,
    reason: deltaMinutes === 0 ? "Placed at planned slot" : `Shifted +${deltaMinutes}m due to team/venue constraints`,
    timestamp: new Date().toISOString(),
  };

  return {
    match,
    logEntry,
    placed: true,
    deltaMinutes,
  };
}
