import type { Match, Tournament } from "../types";

export const CRICKET_EXHIBITION_MATCH_ID = "cricket-m-exhibition-01";
export const EXHIBITION_HOME_TEAM_ID = "se-7a-m";
export const EXHIBITION_AWAY_TEAM_ID = "alumni-m";

/**
 * Builds the opening non-tournament Cricket (Male) exhibition match:
 * Previous Champion (SE 7A) vs Alumni, scheduled at the opening slot of
 * Cricket (Male)'s first playable day so it runs first and does not affect
 * tournament standings or bracket progression.
 */
export function buildCricketMaleExhibitionMatch(
  tournament: Tournament,
  existingMatches: Match[] = []
): Match | null {
  if (existingMatches.some((m) => m.id === CRICKET_EXHIBITION_MATCH_ID || m.isExhibition)) {
    return null;
  }

  const cricket = tournament.sports.find((s) => s.sportId === "cricket");
  if (!cricket || !cricket.maleEnabled) return null;

  const maleVenues = cricket.venues?.male ?? [];
  if (maleVenues.length === 0) return null;

  const maleClassIds = cricket.classIds?.male ?? tournament.classes;
  if (!maleClassIds.includes("se-7a")) return null;

  const duration = Math.max(1, cricket.matchDurationMinutes || 40);
  const splitDays =
    cricket.genderScheduleMode === "split_days" &&
    cricket.maleEnabled &&
    cricket.femaleEnabled
      ? cricket.genderDayAssignments?.male
      : undefined;

  for (let day = 1; day <= tournament.days; day++) {
    if (splitDays && !splitDays.includes(day)) continue;

    const tWin = tournament.dayTimings.find((d) => d.day === day);
    if (!tWin) continue;

    const sWin = cricket.dayTimings?.find((d) => d.day === day);
    const gWin = !splitDays
      ? cricket.genderDayTimings?.male?.find((d) => d.day === day)
      : undefined;

    const winStart = Math.max(
      tWin.startMinutes,
      sWin?.startMinutes ?? tWin.startMinutes,
      gWin?.startMinutes ?? 0
    );
    const winEnd = Math.min(
      tWin.endMinutes,
      sWin?.endMinutes ?? tWin.endMinutes,
      gWin?.endMinutes ?? 1440
    );

    if (winEnd - winStart < duration) continue;

    const start = winStart;
    const end = start + duration;

    const venue = maleVenues.find(
      (v) =>
        !existingMatches.some(
          (m) =>
            m.day === day &&
            m.venueId === v.id &&
            !(m.end <= start || m.start >= end)
        )
    );
    if (!venue) continue;

    const teamBusy = existingMatches.some(
      (m) =>
        m.day === day &&
        !(m.end <= start || m.start >= end) &&
        (m.home === EXHIBITION_HOME_TEAM_ID || m.away === EXHIBITION_HOME_TEAM_ID)
    );
    if (teamBusy) continue;

    return {
      id: CRICKET_EXHIBITION_MATCH_ID,
      sportId: "cricket",
      gender: "male",
      round: -1,
      rounds: 1,
      roundName: "Exhibition Match (Previous Winner vs Alumni)",
      index: 0,
      feeders: [{ team: EXHIBITION_HOME_TEAM_ID }, { team: EXHIBITION_AWAY_TEAM_ID }],
      home: EXHIBITION_HOME_TEAM_ID,
      away: EXHIBITION_AWAY_TEAM_ID,
      venueId: venue.id,
      day,
      start,
      end,
      provisional: false,
      isExhibition: true,
      status: "scheduled",
      winner: null,
    };
  }

  return null;
}

