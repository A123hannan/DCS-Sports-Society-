import type { Match, Tournament } from "../types";

export type MatchSide = "home" | "away";

export type TeamSwapResult =
  | { success: true; matches: Match[]; affectedMatchId: string }
  | { success: false; error: string };

interface MatchSlot {
  day: number;
  start: number;
  end: number;
  venueId: string;
}

export interface SwapConflictResolutionOptions {
  matches: Match[];
  primaryMatchId: string;
  secondaryMatchId: string;
  tournament: Tournament;
  keepPrimarySlot?: boolean;
  isValid: (candidate: Match[]) => boolean;
}

export interface SwapConflictResolutionResult {
  matches: Match[];
  note: string;
}

function canSwapMatchTeams(match: Match): boolean {
  if (match.status !== "scheduled" || match.winner || !match.home || !match.away) {
    return false;
  }
  if (match.round === 0) return true;
  return (
    match.feeders.length === 2 &&
    match.feeders.every((feeder) => "team" in feeder)
  );
}

function getSlotOf(match: Match): MatchSlot {
  return {
    day: match.day,
    start: match.start,
    end: match.end,
    venueId: match.venueId,
  };
}

function applySlot(matches: Match[], matchId: string, slot: MatchSlot): Match[] {
  return matches.map((match) =>
    match.id === matchId ? { ...match, ...slot } : match
  );
}

function swapMatchSlotsUnchecked(
  matches: Match[],
  firstId: string,
  secondId: string
): Match[] | null {
  const first = matches.find((match) => match.id === firstId);
  const second = matches.find((match) => match.id === secondId);
  if (!first || !second || first.id === second.id) return null;
  if (
    first.sportId !== second.sportId ||
    first.gender !== second.gender ||
    first.status !== "scheduled" ||
    second.status !== "scheduled" ||
    first.winner ||
    second.winner
  ) {
    return null;
  }
  const firstSlot = getSlotOf(first);
  const secondSlot = getSlotOf(second);
  return matches.map((match) =>
    match.id === first.id
      ? { ...match, ...secondSlot }
      : match.id === second.id
        ? { ...match, ...firstSlot }
        : match
  );
}

function getMatchDayWindow(
  tournament: Tournament,
  match: Match,
  day: number
): { start: number; end: number } | null {
  const tournamentWindow = tournament.dayTimings.find((entry) => entry.day === day);
  if (!tournamentWindow) return null;

  const sportCfg = tournament.sports.find((entry) => entry.sportId === match.sportId);
  if (!sportCfg) return null;

  const genderSpecific = sportCfg.genderDayTimings?.[match.gender]?.find(
    (entry) => entry.day === day
  );
  const sportTiming =
    genderSpecific ?? sportCfg.dayTimings?.find((entry) => entry.day === day);

  const start = Math.max(
    tournamentWindow.startMinutes,
    sportTiming?.startMinutes ?? tournamentWindow.startMinutes
  );
  const end = Math.min(
    tournamentWindow.endMinutes,
    sportTiming?.endMinutes ?? tournamentWindow.endMinutes
  );
  return start < end ? { start, end } : null;
}

function getCandidateSlotsForMatch(
  matches: Match[],
  target: Match,
  tournament: Tournament,
  ignoredMatchIds: Set<string>
): MatchSlot[] {
  const sportCfg = tournament.sports.find((entry) => entry.sportId === target.sportId);
  if (!sportCfg) return [];

  const venues = sportCfg.venues[target.gender];
  if (!venues || venues.length === 0) return [];

  const duration = Math.max(1, target.end - target.start || sportCfg.matchDurationMinutes);
  const step = Math.max(5, sportCfg.matchDurationMinutes + sportCfg.bufferMinutes);
  const teamIds = [target.home, target.away].filter((id): id is string => Boolean(id));

  const dayOrder = Array.from({ length: tournament.days }, (_, index) => index + 1).sort(
    (a, b) =>
      Math.abs(a - target.day) - Math.abs(b - target.day) || a - b
  );

  const slots: MatchSlot[] = [];
  for (const day of dayOrder) {
    const window = getMatchDayWindow(tournament, target, day);
    if (!window || window.end - window.start < duration) continue;

    const existingStarts = matches
      .filter((entry) => entry.day === day && entry.sportId === target.sportId)
      .map((entry) => entry.start);

    const candidateStarts = new Set<number>();
    for (let s = window.start; s + duration <= window.end; s += step) {
      candidateStarts.add(s);
    }
    for (let s = window.start; s + duration <= window.end; s += 15) {
      candidateStarts.add(s);
    }
    for (const s of existingStarts) {
      if (s >= window.start && s + duration <= window.end) {
        candidateStarts.add(s);
      }
    }

    const sortedStarts = Array.from(candidateStarts).sort(
      (a, b) => Math.abs(a - target.start) - Math.abs(b - target.start) || a - b
    );
    const orderedVenues = [...venues].sort((a, b) =>
      a.id === target.venueId ? -1 : b.id === target.venueId ? 1 : a.id.localeCompare(b.id)
    );

    const dayMatches = matches.filter(
      (entry) => entry.day === day && !ignoredMatchIds.has(entry.id)
    );

    for (const start of sortedStarts) {
      const end = start + duration;
      const teamBusy = dayMatches.some(
        (other) =>
          !(end <= other.start || start >= other.end) &&
          teamIds.some((teamId) => other.home === teamId || other.away === teamId)
      );
      if (teamBusy) continue;

      for (const venue of orderedVenues) {
        const venueBusy = dayMatches.some(
          (other) =>
            other.venueId === venue.id && !(end <= other.start || start >= other.end)
        );
        if (venueBusy) continue;
        slots.push({ day, start, end, venueId: venue.id });
      }
    }
  }

  return slots;
}

export function exchangeFixtureSlots(
  matches: Match[],
  firstMatchId: string,
  secondMatchId: string
): Match[] | null {
  const first = matches.find((match) => match.id === firstMatchId);
  const second = matches.find((match) => match.id === secondMatchId);
  if (
    !first ||
    !second ||
    first.id === second.id ||
    first.sportId !== second.sportId ||
    first.gender !== second.gender ||
    first.round !== second.round ||
    !canSwapMatchTeams(first) ||
    !canSwapMatchTeams(second)
  ) {
    return null;
  }

  return swapMatchSlotsUnchecked(matches, first.id, second.id);
}

export function resolveSwappedFixtureConflicts({
  matches,
  primaryMatchId,
  secondaryMatchId,
  tournament,
  keepPrimarySlot = false,
  isValid,
}: SwapConflictResolutionOptions): SwapConflictResolutionResult | null {
  const primary = matches.find((match) => match.id === primaryMatchId);
  const secondary = matches.find((match) => match.id === secondaryMatchId);
  if (!primary || !secondary) return null;

  // 1. Exact slot exchange between the two swapped matches
  if (!keepPrimarySlot) {
    const directExchange = exchangeFixtureSlots(matches, primary.id, secondary.id);
    if (directExchange && isValid(directExchange)) {
      return {
        matches: directExchange,
        note: `Exchanged the schedule slots of ${primary.id} and ${secondary.id} to preserve team rest.`,
      };
    }
  }

  // 2. Relocate secondary match to a clash-free open slot
  for (const slot of getCandidateSlotsForMatch(
    matches,
    secondary,
    tournament,
    new Set([secondary.id])
  )) {
    const candidate = applySlot(matches, secondary.id, slot);
    if (isValid(candidate)) {
      return {
        matches: candidate,
        note: `Moved ${secondary.id} to Day ${slot.day} to avoid team or rest conflicts.`,
      };
    }
  }

  // 3. Relocate primary match to a clash-free open slot (unless user specified a new slot)
  if (!keepPrimarySlot) {
    for (const slot of getCandidateSlotsForMatch(
      matches,
      primary,
      tournament,
      new Set([primary.id])
    )) {
      const candidate = applySlot(matches, primary.id, slot);
      if (isValid(candidate)) {
        return {
          matches: candidate,
          note: `Moved ${primary.id} to Day ${slot.day} to avoid team or rest conflicts.`,
        };
      }
    }
  }

  // 4. Exchange one swapped match with another unplayed match in the same sport division & round
  const tryThirdPartyExchange = (
    fixedOrMoveId: string,
    otherId: string
  ): SwapConflictResolutionResult | null => {
    const anchor = matches.find((entry) => entry.id === fixedOrMoveId);
    const other = matches.find((entry) => entry.id === otherId);
    if (!anchor || !other) return null;

    const thirdCandidates = matches.filter(
      (entry) =>
        entry.id !== primary.id &&
        entry.id !== secondary.id &&
        entry.sportId === anchor.sportId &&
        entry.gender === anchor.gender &&
        entry.round === anchor.round &&
        entry.status === "scheduled" &&
        !entry.winner
    );

    for (const third of thirdCandidates) {
      const swapped = swapMatchSlotsUnchecked(matches, anchor.id, third.id);
      if (!swapped) continue;
      if (isValid(swapped)) {
        return {
          matches: swapped,
          note: `Exchanged the schedule slot of ${anchor.id} with ${third.id} to resolve team overlap.`,
        };
      }
      for (const slot of getCandidateSlotsForMatch(
        swapped,
        other,
        tournament,
        new Set([other.id])
      ).slice(0, 30)) {
        const nextCandidate = applySlot(swapped, other.id, slot);
        if (isValid(nextCandidate)) {
          return {
            matches: nextCandidate,
            note: `Exchanged ${anchor.id} with ${third.id} and moved ${other.id} to Day ${slot.day} to resolve conflicts.`,
          };
        }
      }
    }
    return null;
  };

  const secondaryExchange = tryThirdPartyExchange(secondary.id, primary.id);
  if (secondaryExchange) return secondaryExchange;
  if (!keepPrimarySlot) {
    const primaryExchange = tryThirdPartyExchange(primary.id, secondary.id);
    if (primaryExchange) return primaryExchange;
  }

  // 5. Relocate both swapped matches to open conflict-free slots
  if (!keepPrimarySlot) {
    const primaryOpenSlots = getCandidateSlotsForMatch(
      matches,
      primary,
      tournament,
      new Set([primary.id, secondary.id])
    ).slice(0, 25);

    for (const pSlot of primaryOpenSlots) {
      const withPrimaryMoved = applySlot(matches, primary.id, pSlot);
      const updatedSecondary = withPrimaryMoved.find((entry) => entry.id === secondary.id)!;
      const secondaryOpenSlots = getCandidateSlotsForMatch(
        withPrimaryMoved,
        updatedSecondary,
        tournament,
        new Set([secondary.id])
      ).slice(0, 25);

      for (const sSlot of secondaryOpenSlots) {
        const candidate = applySlot(withPrimaryMoved, secondary.id, sSlot);
        if (isValid(candidate)) {
          return {
            matches: candidate,
            note: `Rescheduled ${primary.id} (Day ${pSlot.day}) and ${secondary.id} (Day ${sSlot.day}) to resolve conflicts.`,
          };
        }
      }
    }
  }

  // 6. Cross-sport minimal adjustment: move an overlapping unplayed match of the swapped teams
  const swappedTeamIds = new Set(
    [primary.home, primary.away, secondary.home, secondary.away].filter(
      (id): id is string => Boolean(id)
    )
  );
  const crossSportConflicts = matches.filter(
    (entry) =>
      entry.id !== primary.id &&
      entry.id !== secondary.id &&
      entry.status === "scheduled" &&
      !entry.winner &&
      [entry.home, entry.away].some((teamId) => teamId && swappedTeamIds.has(teamId)) &&
      [primary, secondary].some(
        (target) =>
          target.day === entry.day &&
          !(target.end <= entry.start || target.start >= entry.end) &&
          [target.home, target.away].some((teamId) => teamId === entry.home || teamId === entry.away)
      )
  );

  for (const conflictMatch of crossSportConflicts) {
    for (const slot of getCandidateSlotsForMatch(
      matches,
      conflictMatch,
      tournament,
      new Set([conflictMatch.id])
    ).slice(0, 30)) {
      const movedConflict = applySlot(matches, conflictMatch.id, slot);
      if (isValid(movedConflict)) {
        return {
          matches: movedConflict,
          note: `Moved overlapping fixture ${conflictMatch.id} to Day ${slot.day} to preserve team rest.`,
        };
      }
    }
  }

  return null;
}

export function swapBracketTeam(
  matches: Match[],
  matchId: string,
  side: MatchSide,
  replacementTeamId: string
): TeamSwapResult {
  const target = matches.find((match) => match.id === matchId);
  if (!target) return { success: false, error: "Match not found." };
  if (!canSwapMatchTeams(target)) {
    return { success: false, error: "Only unplayed direct-team matches can have teams changed." };
  }

  const teamSuffix = target.gender === "male" ? "-m" : "-f";
  if (!replacementTeamId.endsWith(teamSuffix)) {
    return { success: false, error: "Choose a class from the same gender division." };
  }

  const currentTeamId = target[side];
  if (!currentTeamId) {
    return { success: false, error: "The selected fixture slot does not contain a team." };
  }
  if (currentTeamId === replacementTeamId) {
    return { success: false, error: "The selected class is already in this fixture slot." };
  }
  if (target[side === "home" ? "away" : "home"] === replacementTeamId) {
    return { success: false, error: "A team cannot play against itself." };
  }

  const divisionMatches = matches.filter(
    (match) =>
      match.sportId === target.sportId &&
      match.gender === target.gender &&
      match.round === target.round &&
      (target.round === 0 || match.groupId === target.groupId)
  );
  const replacementFixtures = divisionMatches.filter(
    (match) =>
      match.id !== target.id &&
      canSwapMatchTeams(match) &&
      (match.home === replacementTeamId || match.away === replacementTeamId)
  );
  const currentTeamFixtures = divisionMatches.filter(
    (match) =>
      match.home === currentTeamId || match.away === currentTeamId
  );

  if (replacementFixtures.length !== 1) {
    return {
      success: false,
      error: "The selected class must have one other unplayed match in this round, sport, and division.",
    };
  }
  if (currentTeamFixtures.length !== 1) {
    return { success: false, error: "The current class does not have a unique fixture in this round." };
  }

  const replacementFixture = replacementFixtures[0];
  if (replacementFixture.status !== "scheduled" || replacementFixture.winner) {
    return { success: false, error: "Both affected fixtures must be unplayed." };
  }

  const nextMatches = matches.map((match) => ({
    ...match,
    feeders: [...match.feeders] as Match["feeders"],
  }));
  const nextTarget = nextMatches.find((match) => match.id === target.id)!;
  const nextReplacementFixture = nextMatches.find(
    (match) => match.id === replacementFixture.id
  )!;
  const replacementSide: 0 | 1 = nextReplacementFixture.home === replacementTeamId ? 0 : 1;
  const targetSide: 0 | 1 = side === "home" ? 0 : 1;

  if (targetSide === 0) nextTarget.home = replacementTeamId;
  else nextTarget.away = replacementTeamId;
  if (replacementSide === 0) nextReplacementFixture.home = currentTeamId;
  else nextReplacementFixture.away = currentTeamId;

  nextTarget.feeders[targetSide] = { team: replacementTeamId };
  nextReplacementFixture.feeders[replacementSide] = { team: currentTeamId };

  return {
    success: true,
    matches: nextMatches,
    affectedMatchId: replacementFixture.id,
  };
}
