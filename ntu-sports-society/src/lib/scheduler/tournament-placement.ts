import type { Match, Settings, Sport, Tournament } from "../types";
import { Schedule } from "./plan";
import { validateSchedule } from "./validate";

export interface TournamentPlacement {
  matches: Match[];
  violations: ReturnType<typeof validateSchedule>;
}

export function getLatestDayByMatch(
  tournament: Tournament,
  matches: Match[],
  minRestOverride?: number
): Map<string, number> {
  const finalDay = tournament.days;
  const lastPreliminaryRound = Math.max(
    0,
    ...matches.map((match) => match.rounds - 2)
  );
  const lastPreliminaryDay = Math.max(1, finalDay - 1);
  const minRest = minRestOverride ?? tournament.restSameSport ?? 60;
  const sportMap = new Map(tournament.sports.map((s) => [s.sportId, s]));
  const tournWindowMap = new Map((tournament.dayTimings ?? []).map((t) => [t.day, t]));

  const computeAdaptiveDeadline = (match: Match): number => {
    const sport = sportMap.get(match.sportId);
    if (!sport) return lastPreliminaryDay;
    const isSplitDays =
      sport.genderScheduleMode === "split_days" &&
      sport.maleEnabled &&
      sport.femaleEnabled;
    const assigned = isSplitDays ? sport.genderDayAssignments?.[match.gender] : undefined;
    const roundsPerDay = new Map<number, number>();
    const playableDays: number[] = [];

    for (let d = 1; d <= lastPreliminaryDay; d++) {
      if (isSplitDays && assigned && !assigned.includes(d)) continue;
      const tWin = tournWindowMap.get(d);
      const sWin = sport.dayTimings?.find((t) => t.day === d);
      const gWin = !isSplitDays
        ? sport.genderDayTimings?.[match.gender]?.find((t) => t.day === d)
        : undefined;
      const start = Math.max(
        tWin?.startMinutes ?? 0,
        sWin?.startMinutes ?? 0,
        gWin?.startMinutes ?? 0
      );
      const end = Math.min(
        tWin?.endMinutes ?? 1440,
        sWin?.endMinutes ?? 1440,
        gWin?.endMinutes ?? 1440
      );
      const span = end - start;
      if (span >= sport.matchDurationMinutes) {
        playableDays.push(d);
        const rCap =
          1 + Math.floor((span - sport.matchDurationMinutes) / Math.max(1, sport.matchDurationMinutes + minRest));
        roundsPerDay.set(d, Math.max(1, rCap));
      }
    }

    if (playableDays.length === 0) return lastPreliminaryDay;
    const remRounds = Math.max(0, match.rounds - 2 - match.round);
    if (remRounds === 0) return playableDays[playableDays.length - 1];

    let accum = 0;
    let deadline = playableDays[0];
    for (let i = playableDays.length - 1; i >= 0; i--) {
      const d = playableDays[i];
      const capD = roundsPerDay.get(d) ?? 1;
      if (accum + (capD - 1) >= remRounds) {
        deadline = d;
        break;
      }
      accum += capD;
      deadline = playableDays[Math.max(0, i - 1)];
    }
    return Math.min(lastPreliminaryDay, Math.max(1, deadline));
  };

  return new Map(
    matches.map((match) => {
      const isFinal = match.round === match.rounds - 1;
      let targetMaxDay = finalDay;
      const sport = sportMap.get(match.sportId);
      const usesSplitDays =
        sport?.genderScheduleMode === "split_days" &&
        sport.maleEnabled &&
        sport.femaleEnabled;

      if (!isFinal) {
        if (finalDay < 6) {
          targetMaxDay = finalDay;
        } else if (usesSplitDays) {
          targetMaxDay = computeAdaptiveDeadline(match);
        } else {
          const isRacketSport =
            match.sportId === "badminton" || match.sportId === "tabletennis";
          if (isRacketSport) {
            const lastRoundBeforeFinal = match.rounds - 2;
            targetMaxDay = Math.min(
              lastPreliminaryDay,
              Math.max(1, finalDay - (lastRoundBeforeFinal - match.round) - 1)
            );
          } else {
            targetMaxDay = Math.min(
              lastPreliminaryDay,
              Math.max(1, finalDay - (lastPreliminaryRound - match.round))
            );
          }
          if (match.round === 0) {
            targetMaxDay = Math.min(targetMaxDay, Math.min(3, lastPreliminaryDay));
          }
          if (
            match.round === 1 &&
            isRacketSport &&
            match.feeders.some((feeder) => "team" in feeder)
          ) {
            targetMaxDay = Math.min(targetMaxDay, Math.min(3, lastPreliminaryDay));
          }
        }
      }
      return [match.id, targetMaxDay];
    })
  );
}

export function getFirstRoundDailyTargets(
  matches: Match[],
  latestDayByMatch: Map<string, number>
): Map<string, number> {
  const firstRoundsByDivision = new Map<string, { count: number; latestDay: number }>();
  for (const match of matches) {
    if (match.round !== 0 || match.round === match.rounds - 1) continue;
    const divisionId = `${match.sportId}:${match.gender}`;
    const summary = firstRoundsByDivision.get(divisionId) ?? { count: 0, latestDay: 1 };
    summary.count++;
    summary.latestDay = Math.max(summary.latestDay, latestDayByMatch.get(match.id) ?? 1);
    firstRoundsByDivision.set(divisionId, summary);
  }

  return new Map(
    [...firstRoundsByDivision].map(([divisionId, summary]) => [
      divisionId,
      Math.max(1, Math.min(5, Math.floor(summary.count / summary.latestDay))),
    ])
  );
}

export function getPreliminaryDailyTargets(
  matches: Match[],
  preliminaryDays: number
): Map<string, number> {
  const counts = new Map<string, number>();
  for (const match of matches) {
    if (match.round >= match.rounds - 1) continue;
    const divisionId = `${match.sportId}:${match.gender}`;
    counts.set(divisionId, (counts.get(divisionId) ?? 0) + 1);
  }

  return new Map(
    [...counts].map(([divisionId, count]) => [
      divisionId,
      Math.min(5, Math.floor(count / preliminaryDays)),
    ])
  );
}

export function placeTournamentMatches(
  tournament: Tournament,
  matches: Match[],
  configuredSports: Sport[],
  settings: Settings,
  options: { relaxDeadlines?: boolean; reservedMatches?: Match[] } = {}
): TournamentPlacement {
  void options.relaxDeadlines;
  const latestDayByMatch = getLatestDayByMatch(
    tournament,
    matches,
    settings.restSameSport
  );
  const firstRoundTargets = getFirstRoundDailyTargets(matches, latestDayByMatch);

  // Pass sports through without overriding startDay — the new placeAll handles
  // round sequencing directly by tracking the max day of each completed round.
  const schedule = new Schedule(configuredSports, matches, settings);
  for (const reserved of options.reservedMatches ?? []) {
    schedule.reserveExternalMatch(reserved);
  }
  schedule.placeAll(
    configuredSports.map((sport) => sport.id),
    latestDayByMatch,
    firstRoundTargets
  );

  const combined = options.reservedMatches?.length
    ? [...options.reservedMatches, ...schedule.matches]
    : schedule.matches;
  const violations = validateSchedule(combined, configuredSports, settings);
  const sortedMatches = [...combined].sort(
    (a, b) => a.day - b.day || a.start - b.start || a.id.localeCompare(b.id)
  );
  return { matches: sortedMatches, violations };
}
