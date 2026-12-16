import type { Match } from "../types";

export type MatchSide = "home" | "away";

export type TeamSwapResult =
  | { success: true; matches: Match[]; affectedMatchId: string }
  | { success: false; error: string };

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
    first.round !== 0 ||
    second.round !== 0 ||
    first.status !== "scheduled" ||
    second.status !== "scheduled" ||
    first.winner ||
    second.winner
  ) {
    return null;
  }

  const firstSlot = {
    day: first.day,
    start: first.start,
    end: first.end,
    venueId: first.venueId,
  };
  const secondSlot = {
    day: second.day,
    start: second.start,
    end: second.end,
    venueId: second.venueId,
  };

  return matches.map((match) =>
    match.id === first.id
      ? { ...match, ...secondSlot }
      : match.id === second.id
        ? { ...match, ...firstSlot }
        : match
  );
}

export function swapBracketTeam(
  matches: Match[],
  matchId: string,
  side: MatchSide,
  replacementTeamId: string
): TeamSwapResult {
  const target = matches.find((match) => match.id === matchId);
  if (!target) return { success: false, error: "Match not found." };
  if (target.round !== 0 || target.status !== "scheduled" || target.winner) {
    return { success: false, error: "Only unplayed first-round matches can have teams changed." };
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
      match.round === 0
  );
  const replacementFixtures = divisionMatches.filter(
    (match) =>
      match.id !== target.id &&
      match.status === "scheduled" &&
      !match.winner &&
      (match.home === replacementTeamId || match.away === replacementTeamId)
  );
  const currentTeamFixtures = divisionMatches.filter(
    (match) =>
      match.home === currentTeamId || match.away === currentTeamId
  );

  if (replacementFixtures.length !== 1) {
    return {
      success: false,
      error: "The selected class must have one other unplayed first-round match in this sport and division.",
    };
  }
  if (currentTeamFixtures.length !== 1) {
    return { success: false, error: "The current class does not have a unique first-round fixture." };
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
