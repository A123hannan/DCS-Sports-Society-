import { describe, expect, it } from "vitest";
import { adaptSportScheduleForDays, resizeDayTimingList } from "@/lib/tournament-dates";
import { getDefaultSportsConfig } from "@/lib/tournament-store";
import type { Match, Tournament } from "@/lib/types";
import { generateSchedule2, validateSchedule2 } from "../schedule2";

function makeSchedule2Tournament(
  days: number,
  classCount: number,
  startMinutes = 540,
  endMinutes = 980
): Tournament {
  const classes = Array.from({ length: classCount }, (_, i) => `class-${i + 1}`);
  const dayTimings = Array.from({ length: days }, (_, idx) => ({
    day: idx + 1,
    startMinutes: idx === 0 ? Math.max(startMinutes, 630) : startMinutes,
    endMinutes,
  }));
  const sports = getDefaultSportsConfig(dayTimings).map((s) => ({
    ...s,
    dayTimings:
      s.sportId === "badminton" || s.sportId === "tabletennis"
        ? dayTimings.map((dt) => ({ day: dt.day, startMinutes: 780, endMinutes: 960 }))
        : dayTimings.map((dt) => ({ ...dt })),
    genderDayTimings:
      s.sportId === "badminton" || s.sportId === "tabletennis"
        ? {
            female: dayTimings.map((dt) => ({
              day: dt.day,
              startMinutes: 780,
              endMinutes: 870,
            })),
            male: dayTimings.map((dt) => ({
              day: dt.day,
              startMinutes: 870,
              endMinutes: 960,
            })),
          }
        : undefined,
  }));

  return {
    id: `s2-test-${days}d-${classCount}c`,
    name: "Schedule 2 Test Gala",
    session: "Spring 2027",
    status: "draft",
    days,
    startDate: "2027-03-01",
    endDate: "2027-03-15",
    dayTimings,
    sports,
    classes,
    announcementText: "",
    createdAt: "2027-02-01T00:00:00.000Z",
    updatedAt: "2027-02-01T00:00:00.000Z",
  };
}

function absMin(day: number, min: number): number {
  return (day - 1) * 1440 + min;
}

function getMinTeamRest(matches: Match[]): number {
  const byTeam = new Map<string, Match[]>();
  for (const m of matches) {
    for (const t of [m.home, m.away]) {
      if (!t) continue;
      const list = byTeam.get(t) ?? [];
      list.push(m);
      byTeam.set(t, list);
    }
  }
  let minGap = Infinity;
  for (const list of byTeam.values()) {
    const ordered = [...list].sort(
      (a, b) => absMin(a.day, a.start) - absMin(b.day, b.start)
    );
    for (let i = 1; i < ordered.length; i++) {
      const prev = ordered[i - 1];
      const curr = ordered[i];
      const gap = absMin(curr.day, curr.start) - absMin(prev.day, prev.end);
      if (gap < minGap) minGap = gap;
    }
  }
  return minGap;
}

function assertStrictRoundByRound(matches: Match[]) {
  const byDiv = new Map<string, Match[]>();
  for (const m of matches) {
    const key = `${m.sportId}:${m.gender}`;
    const list = byDiv.get(key) ?? [];
    list.push(m);
    byDiv.set(key, list);
  }
  for (const [divKey, divMatches] of byDiv) {
    const rounds = [...new Set(divMatches.map((m) => m.round))].sort((a, b) => a - b);
    for (let i = 1; i < rounds.length; i++) {
      const prev = divMatches.filter((m) => m.round === rounds[i - 1]);
      const curr = divMatches.filter((m) => m.round === rounds[i]);
      const prevMaxEnd = Math.max(...prev.map((m) => absMin(m.day, m.end)));
      const currMinStart = Math.min(...curr.map((m) => absMin(m.day, m.start)));
      expect(
        currMinStart,
        `${divKey} round ${rounds[i]} started before round ${rounds[i - 1]} finished`
      ).toBeGreaterThanOrEqual(prevMaxEnd);
    }
  }
}


function makeSevenDayDcsGala(): Tournament {
  const classes = Array.from({ length: 31 }, (_, index) => `dcs-class-${index + 1}`);
  const dayTimings = Array.from({ length: 7 }, (_, index) => ({
    day: index + 1,
    startMinutes: index === 0 ? 735 : 630,
    endMinutes: 990,
  }));
  const sports = getDefaultSportsConfig(dayTimings, classes).map((sport) => {
    const counts: Record<string, { male: number; female: number }> = {
      cricket: { male: 26, female: 10 },
      football: { male: 24, female: 0 },
      basketball: { male: 14, female: 0 },
      badminton: { male: 25, female: 21 },
      tugofwar: { male: 22, female: 12 },
      tabletennis: { male: 21, female: 8 },
    };
    const count = counts[sport.sportId];
    sport.maleEnabled = count.male > 0;
    sport.femaleEnabled = count.female > 0;
    sport.matchDurationMinutes = ({
      cricket: 40,
      football: 30,
      basketball: 25,
      badminton: 20,
      tugofwar: 10,
      tabletennis: 10,
    } as Record<string, number>)[sport.sportId];
    sport.bufferMinutes = 5;
    sport.classIds = {
      male: classes.slice(0, count.male),
      female: classes.slice(0, count.female),
    };
    sport.dayTimings = dayTimings.map((timing) => ({ ...timing }));
    if (sport.sportId === "football") {
      sport.usePreliminaryGroups = true;
      const selected = classes.slice(0, 24);
      sport.preliminaryGroups = {
        male: [selected.slice(0, 6), selected.slice(6, 12), selected.slice(12, 18), selected.slice(18, 24)],
      };
    }
    return sport;
  });

  return {
    id: "dcs-seven-day-capacity-test",
    name: "NTU DCS Annual Sports Gala 2026",
    session: "Fall 2026",
    status: "draft",
    days: 7,
    startDate: "2026-12-21",
    endDate: "2026-12-29",
    dayTimings,
    sports,
    classes,
    announcementText: "",
    createdAt: "2026-12-01T00:00:00.000Z",
    updatedAt: "2026-12-01T00:00:00.000Z",
  };
}

describe("Schedule 2 round-by-round max-fun engine", () => {
  it("paces each sport at 5-8 preliminary matches per day", () => {
    const tournament = makeSchedule2Tournament(6, 16, 540, 980);
    for (const sport of tournament.sports) {
      const enabled = sport.sportId === "football" || sport.sportId === "basketball";
      sport.maleEnabled = enabled;
      sport.femaleEnabled = false;
      if (enabled) {
        sport.venues.male = [
          { id: `${sport.sportId}-1`, name: `${sport.name} 1` },
          { id: `${sport.sportId}-2`, name: `${sport.name} 2` },
        ];
      }
    }

    const result = generateSchedule2(tournament, 20261219);
    expect(result.success, result.error).toBe(true);

    for (const sportId of ["football", "basketball"]) {
      const sportMatches = result.matches.filter(
        (match) =>
          match.sportId === sportId &&
          match.round < match.rounds - 1
      );
      if (sportMatches.length < 5 * (tournament.days - 1)) continue;
      for (let day = 1; day < tournament.days; day++) {
        const count = sportMatches.filter((match) => match.day === day).length;
        expect(count, `${sportId} Day ${day} match count`).toBeGreaterThanOrEqual(5);
        expect(count, `${sportId} Day ${day} match count`).toBeLessThanOrEqual(8);
      }
    }
  });

  it("uses fixed preliminary groups when enabled for a sport", () => {
    const tournament = makeSchedule2Tournament(6, 28, 540, 980);
    for (const sport of tournament.sports) {
      const enabled = sport.sportId === "football";
      sport.maleEnabled = enabled;
      sport.femaleEnabled = false;
      if (enabled) {
        sport.usePreliminaryGroups = true;
        const groups: string[][] = [[], [], [], []];
        tournament.classes.forEach((classId, index) => {
          groups[index % 4].push(classId);
        });
        sport.preliminaryGroups = { male: groups };
        sport.venues.male = [
          { id: "football-group-1", name: "Group Pitch 1" },
          { id: "football-group-2", name: "Group Pitch 2" },
        ];
      }
    }

    const result = generateSchedule2(tournament, 20261219);
    expect(result.success, result.error).toBe(true);

    const footballPreliminaries = result.matches.filter(
      (match) =>
        match.sportId === "football" &&
        match.gender === "male" &&
        match.roundName.startsWith("Round")
    );
    expect(footballPreliminaries.length).toBeGreaterThan(0);
    const groups = tournament.sports
      .find((sport) => sport.sportId === "football")!
      .preliminaryGroups!.male!;
    const oddGroupCount = groups.filter((group) => group.length % 2 === 1).length;
    const maxCrossGroupPerRound = Math.floor(oddGroupCount / 2);
    const byRound = new Map<number, typeof footballPreliminaries>();
    for (const match of footballPreliminaries) {
      const list = byRound.get(match.round) ?? [];
      list.push(match);
      byRound.set(match.round, list);
    }
    for (const [round, roundMatches] of byRound) {
      let crossGroupCount = 0;
      const roundTeams = new Set<string>();
      for (const match of roundMatches) {
        if (match.home) roundTeams.add(match.home);
        if (match.away) roundTeams.add(match.away);
        const homeClass = match.home?.replace(/-m$/, "");
        const awayClass = match.away?.replace(/-m$/, "");
        const sameGroup = groups.some(
          (group) =>
            Boolean(homeClass && group.includes(homeClass)) &&
            Boolean(awayClass && group.includes(awayClass))
        );
        if (!sameGroup) crossGroupCount++;
      }
      expect(crossGroupCount, `Round ${round + 1} cross-group bye fillers`).toBeLessThanOrEqual(
        maxCrossGroupPerRound
      );
      if (tournament.classes.length % 2 === 0) {
        expect(roundTeams.size, `Round ${round + 1} unique teams`).toBe(tournament.classes.length);
      }
    }
  });

  it("completes every round before starting the next round (never mixed)", () => {
    const tournament = makeSchedule2Tournament(6, 12, 540, 980);
    const result = generateSchedule2(tournament, 202710);

    expect(result.success, result.error).toBe(true);
    expect(validateSchedule2(result.matches, tournament)).toEqual([]);
    assertStrictRoundByRound(result.matches);
  });

  it("identifies men-only, women-only, and both-gender sports with custom class pools", () => {
    const tournament = makeSchedule2Tournament(6, 6, 540, 960);
    for (const s of tournament.sports) {
      if (s.sportId === "cricket") {
        s.maleEnabled = true;
        s.femaleEnabled = false;
        s.classIds = { male: ["class-1", "class-2", "class-3", "class-4"] };
      } else if (s.sportId === "badminton") {
        s.maleEnabled = false;
        s.femaleEnabled = true;
        s.classIds = { female: ["class-1", "class-2", "class-3", "class-4", "class-5"] };
      } else if (s.sportId === "football") {
        s.maleEnabled = true;
        s.femaleEnabled = true;
        s.classIds = {
          male: tournament.classes,
          female: ["class-1", "class-2", "class-3", "class-4"],
        };
      } else {
        s.maleEnabled = false;
        s.femaleEnabled = false;
      }
    }

    const result = generateSchedule2(tournament, 202711);
    expect(result.success, result.error).toBe(true);
    expect(validateSchedule2(result.matches, tournament)).toEqual([]);
    assertStrictRoundByRound(result.matches);

    const divKeys = new Set(result.matches.map((m) => `${m.sportId}:${m.gender}`));
    expect(divKeys).toEqual(
      new Set(["cricket:male", "badminton:female", "football:male", "football:female"])
    );
  });

  it("uses Qualification + Top 8 format where every class plays 2+ matches even for odd counts (e.g., 15 or 27 classes)", () => {
    const tournament = makeSchedule2Tournament(8, 15, 540, 980);
    for (const s of tournament.sports) {
      s.maleEnabled = s.sportId === "football";
      s.femaleEnabled = false;
      if (s.sportId === "football") {
        s.venues.male = [
          { id: "fb-1", name: "Pitch 1" },
          { id: "fb-2", name: "Pitch 2" },
        ];
      }
    }

    const res = generateSchedule2(tournament, 202712);
    expect(res.success, res.error).toBe(true);
    expect(validateSchedule2(res.matches, tournament)).toEqual([]);
    assertStrictRoundByRound(res.matches);

    const fbSummary = res.summary?.divisions.find((d) => d.sportId === "football");
    expect(fbSummary?.format).toMatch(/^qual_[234]_top8$/);

    // Every one of the 15 teams must have at least 2 scheduled qualification matches
    const qualCounts = new Map<string, number>();
    for (const m of res.matches.filter((x) => Boolean(x.groupId))) {
      if (m.home) qualCounts.set(m.home, (qualCounts.get(m.home) ?? 0) + 1);
      if (m.away) qualCounts.set(m.away, (qualCounts.get(m.away) ?? 0) + 1);
    }
    expect(qualCounts.size).toBe(15);
    const counts = [...qualCounts.values()];
    const expectedQualPerTeam =
      fbSummary?.format === "qual_4_top8" ? 4 : fbSummary?.format === "qual_3_top8" ? 3 : 2;
    const maxExpected = expectedQualPerTeam + ((15 * expectedQualPerTeam) % 2);
    for (const c of counts) {
      expect(c).toBeGreaterThanOrEqual(expectedQualPerTeam);
      expect(c).toBeLessThanOrEqual(maxExpected);
    }

    // Must have 4 Quarter-finals, 2 Semi-finals, and 1 Final referencing Top 8
    const qfs = res.matches.filter((m) => m.roundName === "Quarter-final");
    expect(qfs).toHaveLength(4);
    const maxSeed = Math.max(
      ...qfs.flatMap((m) =>
        m.feeders.map((f) => ("group" in f ? f.rank : 0))
      )
    );
    expect(maxSeed).toBe(8);
  });

  it("maximizes total matches dynamically as days increase", () => {
    const shortTourney = makeSchedule2Tournament(3, 8, 600, 900);
    const longTourney = makeSchedule2Tournament(9, 8, 540, 980);
    for (const t of [shortTourney, longTourney]) {
      for (const s of t.sports) {
        s.maleEnabled = s.sportId === "basketball";
        s.femaleEnabled = false;
      }
    }

    const shortRes = generateSchedule2(shortTourney, 202713);
    const longRes = generateSchedule2(longTourney, 202713);

    expect(shortRes.success, shortRes.error).toBe(true);
    expect(longRes.success, longRes.error).toBe(true);
    expect(longRes.matches.length).toBeGreaterThan(shortRes.matches.length);
    const shortMaxRound = Math.max(...shortRes.matches.map((match) => match.round));
    const longMaxRound = Math.max(...longRes.matches.map((match) => match.round));
    expect(longMaxRound).toBeGreaterThan(shortMaxRound);
    for (let day = 1; day <= 4; day++) {
      const matchCount = longRes.matches.filter((match) => match.day === day).length;
      expect(matchCount).toBeGreaterThan(0);
    }
    assertStrictRoundByRound(shortRes.matches);
    assertStrictRoundByRound(longRes.matches);
  });

  it("enforces zero same-team overlaps across all sports and maintains ~45-min rest gaps", () => {
    const tournament = makeSchedule2Tournament(6, 8, 540, 960);
    const result = generateSchedule2(tournament, 202714);

    expect(result.success, result.error).toBe(true);
    expect(validateSchedule2(result.matches, tournament)).toEqual([]);
    assertStrictRoundByRound(result.matches);
    expect(getMinTeamRest(result.matches)).toBeGreaterThanOrEqual(45);
  });

  it("handles 27 classes across mixed narrow/wide sport windows cleanly round by round", () => {
    const tournament = makeSchedule2Tournament(10, 27, 540, 980);
    for (const s of tournament.sports) {
      if (s.sportId === "badminton" || s.sportId === "tabletennis") {
        s.dayTimings = tournament.dayTimings.map((dt) => ({
          day: dt.day,
          startMinutes: 840,
          endMinutes: 960,
        }));
        s.genderDayTimings = {
          female: tournament.dayTimings.map((dt) => ({
            day: dt.day,
            startMinutes: 840,
            endMinutes: 900,
          })),
          male: tournament.dayTimings.map((dt) => ({
            day: dt.day,
            startMinutes: 900,
            endMinutes: 960,
          })),
        };
      }
    }

    const res = generateSchedule2(tournament, 202715);
    expect(res.success, res.error).toBe(true);
    expect(validateSchedule2(res.matches, tournament)).toEqual([]);
    assertStrictRoundByRound(res.matches);

    // Every sport & gender division with >= 4 teams (including tight-window Badminton & Table Tennis) must include Semi-finals
    for (const div of res.summary?.divisions ?? []) {
      const sfs = res.matches.filter(
        (m) =>
          m.sportId === div.sportId &&
          m.gender === div.gender &&
          m.roundName.includes("Semi-final")
      );
      expect(sfs.length, `${div.sportId}:${div.gender} (${div.format}) missing Semi-finals`).toBeGreaterThanOrEqual(2);
    }
  }, 30000);

  it("adapts rest slightly below 45m (>=30m) when tight sport hours require it", () => {
    const tournament = makeSchedule2Tournament(3, 4, 600, 720);
    for (const s of tournament.sports) {
      const enabled = s.sportId === "football" || s.sportId === "basketball";
      s.maleEnabled = enabled;
      s.femaleEnabled = false;
      if (enabled) {
        s.matchDurationMinutes = 30;
        s.bufferMinutes = 5;
        s.venues.male = [{ id: `${s.sportId}-1`, name: s.sportId }];
      }
    }

    const res = generateSchedule2(tournament, 202716);
    expect(res.success, res.error).toBe(true);
    expect(validateSchedule2(res.matches, tournament, { minRestFloor: 30 })).toEqual([]);
    assertStrictRoundByRound(res.matches);
  });

  it("balances preliminary matches across every day, includes semi-finals, and staggers finals", () => {
    const tournament = makeSchedule2Tournament(6, 16, 540, 980);
    for (const s of tournament.sports) {
      s.maleEnabled = s.sportId === "football" || s.sportId === "basketball" || s.sportId === "cricket";
      s.femaleEnabled = false;
      if (s.sportId === "football" || s.sportId === "basketball") {
        s.venues.male = [
          { id: `${s.sportId}-1`, name: `${s.sportId} 1` },
          { id: `${s.sportId}-2`, name: `${s.sportId} 2` },
        ];
      }
    }

    const res = generateSchedule2(tournament, 202717);
    expect(res.success, res.error).toBe(true);
    expect(validateSchedule2(res.matches, tournament)).toEqual([]);
    assertStrictRoundByRound(res.matches);

    for (const sportId of ["football", "basketball", "cricket"]) {
      const preliminaryMatches = res.matches.filter(
        (match) => match.sportId === sportId && match.gender === "male" && match.round < match.rounds - 1
      );
      if (preliminaryMatches.length < 5 * (tournament.days - 1)) continue;
      for (let day = 1; day < tournament.days; day++) {
        expect(
          preliminaryMatches.filter((match) => match.day === day).length,
          `${sportId} male should have at least five preliminary matches on Day ${day}`
        ).toBeGreaterThanOrEqual(5);
      }
    }

    // Every division with >= 4 teams must include Semi-finals
    for (const sportId of ["football", "basketball", "cricket"]) {
      const sfs = res.matches.filter(
        (m) => m.sportId === sportId && m.roundName.includes("Semi-final")
      );
      expect(sfs.length).toBeGreaterThanOrEqual(2);
    }

    // Preliminary days (Day 1..5) should all be active and well balanced (at least 4-5+ matches/day)
    const dailyTotals = [1, 2, 3, 4, 5].map(
      (d) => res.matches.filter((m) => m.day === d).length
    );
    expect(Math.min(...dailyTotals)).toBeGreaterThanOrEqual(4);
    // Spread across preliminary days should be balanced (max <= 2.5x min)
    expect(Math.max(...dailyTotals)).toBeLessThanOrEqual(Math.min(...dailyTotals) * 2.5);

    // Finals on Day 6 should not all start at the exact same minute
    const finals = res.matches.filter((m) => m.day === 6);
    expect(finals).toHaveLength(3);
    expect(new Set(finals.map((f) => f.start)).size).toBeGreaterThan(1);

    // Every round within a division has a distinct, transparent stage name (Round 1, Round 2, ..., Quarter-final, Semi-final, Final)
    for (const sportId of ["football", "basketball", "cricket"]) {
      const divMatches = res.matches.filter((m) => m.sportId === sportId);
      const byRound = new Map<number, string>();
      for (const m of divMatches) {
        byRound.set(m.round, m.roundName);
      }
      const roundNames = [...byRound.values()];
      expect(new Set(roundNames).size).toBe(roundNames.length);
      expect(roundNames[0]).toBe("Round 1");
    }
  });

  it("puts every team on the field in Days 1-2 when capacity allows and scales rounds cleanly with days", () => {
    const tourney10d = makeSchedule2Tournament(10, 16, 540, 980);
    for (const s of tourney10d.sports) {
      s.maleEnabled = s.sportId === "football" || s.sportId === "basketball";
      s.femaleEnabled = false;
      if (s.maleEnabled) {
        s.venues.male = [
          { id: `${s.sportId}-1`, name: `${s.sportId} 1` },
          { id: `${s.sportId}-2`, name: `${s.sportId} 2` },
        ];
      }
    }

    const res = generateSchedule2(tourney10d, 202718);
    expect(res.success, res.error).toBe(true);
    expect(validateSchedule2(res.matches, tourney10d)).toEqual([]);
    assertStrictRoundByRound(res.matches);

    // 10-day tournament with 16 classes should scale up to qual_4_top8 (4 qualification rounds + QF + SF + Final)
    for (const div of res.summary?.divisions ?? []) {
      expect(div.format).toBe("qual_4_top8");
    }

    // Every class must play at least once in each sport within the first 2 days
    for (const sportId of ["football", "basketball"]) {
      const day12Teams = new Set<string>();
      for (const m of res.matches.filter((x) => x.sportId === sportId && x.day <= 2)) {
        if (m.home) day12Teams.add(m.home);
        if (m.away) day12Teams.add(m.away);
      }
      expect(day12Teams.size).toBe(16);
    }

    // Daily total across Days 1..9 should stay >= 5 matches/day with no starved preliminary days
    for (let d = 1; d <= 9; d++) {
      const count = res.matches.filter((m) => m.day === d).length;
      expect(count).toBeGreaterThanOrEqual(5);
    }
  });

  it("reduces rounds down to 1 qualification round in 4-5 day events and keeps >= 5 matches/day per sport", () => {
    const short5d = makeSchedule2Tournament(5, 16, 540, 980);
    for (const s of short5d.sports) {
      const enabled = s.sportId === "football" || s.sportId === "basketball";
      s.maleEnabled = enabled;
      s.femaleEnabled = enabled;
      if (enabled) {
        s.venues.male = [
          { id: `${s.sportId}-m1`, name: `${s.sportId} M1` },
          { id: `${s.sportId}-m2`, name: `${s.sportId} M2` },
        ];
        s.venues.female = [
          { id: `${s.sportId}-f1`, name: `${s.sportId} F1` },
          { id: `${s.sportId}-f2`, name: `${s.sportId} F2` },
        ];
      }
    }

    const res = generateSchedule2(short5d, 202719);
    expect(res.success, res.error).toBe(true);
    expect(validateSchedule2(res.matches, short5d)).toEqual([]);
    assertStrictRoundByRound(res.matches);

    // A 5-day event may use one or two qualification rounds; later knockout rounds may share the final day.
    for (const div of res.summary?.divisions ?? []) {
      expect([
        "qual_1_top8",
        "qual_1_top4",
        "qual_2_top8",
        "qual_2_top4",
        "single_elimination",
      ]).toContain(div.format);
    }

    // Early days (Days 1..3) should schedule at least 5 matches per sport when volume allows
    for (const sportId of ["football", "basketball"]) {
      for (const d of [1, 2, 3]) {
        const sportDayCount = res.matches.filter((m) => m.sportId === sportId && m.day === d).length;
        expect(sportDayCount).toBeGreaterThanOrEqual(5);
      }
    }
  });

  it("supports split-by-dedicated-days mode for Badminton and Table Tennis", () => {
    const tourney = makeSchedule2Tournament(9, 16, 540, 980);
    for (const s of tourney.sports) {
      s.maleEnabled = s.sportId === "badminton" || s.sportId === "tabletennis";
      s.femaleEnabled = s.sportId === "badminton" || s.sportId === "tabletennis";
      if (s.maleEnabled) {
        s.dayTimings = tourney.dayTimings.map((dt) => ({
          day: dt.day,
          startMinutes: 780,
          endMinutes: 960,
        }));
        s.genderScheduleMode = "split_days";
        s.genderDayAssignments = {
          female: [1, 2, 5, 6, 9],
          male: [3, 4, 7, 8, 9],
        };
      }
    }

    const res = generateSchedule2(tourney, 202720);
    expect(res.success, res.error).toBe(true);
    expect(validateSchedule2(res.matches, tourney)).toEqual([]);
    assertStrictRoundByRound(res.matches);

    for (const m of res.matches) {
      if (m.day < 9) {
        if (m.gender === "female") expect([1, 2, 5, 6]).toContain(m.day);
        if (m.gender === "male") expect([3, 4, 7, 8]).toContain(m.day);
      }
    }
  });

  it("ignores stale split_days on single-gender sports and scales cleanly from 4 to 8 days", () => {
    const base = makeSchedule2Tournament(7, 22, 660, 980);
    base.dayTimings[0] = { day: 1, startMinutes: 720, endMinutes: 980 };
    for (const s of base.sports) {
      if (s.sportId === "tabletennis") {
        s.maleEnabled = true;
        s.femaleEnabled = false;
        s.genderScheduleMode = "split_days";
        s.genderDayAssignments = { male: [1, 7], female: [2, 5, 7] };
        s.dayTimings = base.dayTimings.map((dt) => ({ day: dt.day, startMinutes: 860, endMinutes: 980 }));
        s.genderDayTimings = { male: [], female: [] };
      } else if (s.sportId === "badminton") {
        s.maleEnabled = true;
        s.femaleEnabled = true;
        s.genderScheduleMode = "split_days";
        s.genderDayAssignments = { male: [1, 3, 4, 6, 7], female: [2, 5, 7] };
        s.dayTimings = base.dayTimings.map((dt) => ({ day: dt.day, startMinutes: 860, endMinutes: 980 }));
        s.genderDayTimings = { male: [], female: [] };
      } else {
        s.dayTimings = base.dayTimings.map((dt) => ({ ...dt }));
        s.genderDayTimings = undefined;
      }
    }

    for (const days of [4, 5, 6, 7, 8]) {
      const variant: Tournament = {
        ...base,
        days,
        dayTimings: resizeDayTimingList(base.dayTimings, days) ?? [],
        sports: base.sports.map((s) => adaptSportScheduleForDays(s, days, base.days, base.classes.length)),
      };
      const res = generateSchedule2(variant, 2026);
      expect(res.success, `days=${days}: ${res.error}`).toBe(true);
      expect(validateSchedule2(res.matches, variant)).toEqual([]);
      assertStrictRoundByRound(res.matches);
    }
  }, 30000);
  it("keeps four configured football groups isolated, balances odd groups, and maps quarter-finals exactly", () => {
    const tournament = makeSchedule2Tournament(7, 26, 540, 980);
    for (const sport of tournament.sports) {
      sport.maleEnabled = sport.sportId === "football";
      sport.femaleEnabled = false;
      if (sport.sportId === "football") {
        sport.usePreliminaryGroups = true;
        const groupSizes = [6, 7, 7, 6];
        const groups: string[][] = [];
        let cursor = 0;
        for (const size of groupSizes) {
          groups.push(tournament.classes.slice(cursor, cursor + size));
          cursor += size;
        }
        sport.preliminaryGroups = { male: groups };
        sport.venues.male = [
          { id: "football-pitch-a", name: "Pitch A" },
          { id: "football-pitch-b", name: "Pitch B" },
        ];
      }
    }

    const result = generateSchedule2(tournament, 20261220);
    expect(result.success, result.error).toBe(true);
    expect(validateSchedule2(result.matches, tournament)).toEqual([]);

    const football = result.matches.filter((match) => match.sportId === "football");
    const groupMatches = football.filter((match) => match.roundName.startsWith("Round "));
    const configuredGroups = tournament.sports.find((sport) => sport.sportId === "football")!
      .preliminaryGroups!.male!;

    for (const match of groupMatches) {
      expect(match.home).toBeTruthy();
      expect(match.away).toBeTruthy();
      const homeClass = match.home!.replace(/-m$/, "");
      const awayClass = match.away!.replace(/-m$/, "");
      expect(configuredGroups.some((group) => group.includes(homeClass) && group.includes(awayClass))).toBe(true);
      expect(match.groupId).not.toBe("football-m-qual");
    }

    const gamesPerTeam = new Map<string, number>();
    for (const match of groupMatches) {
      gamesPerTeam.set(match.home!, (gamesPerTeam.get(match.home!) ?? 0) + 1);
      gamesPerTeam.set(match.away!, (gamesPerTeam.get(match.away!) ?? 0) + 1);
    }
    expect(gamesPerTeam.size).toBe(26);
    for (const group of configuredGroups) {
      const groupGameCounts = group.map((classId) => gamesPerTeam.get(`${classId}-m`) ?? 0);
      expect(new Set(groupGameCounts).size).toBe(1);
    }

    const qfs = football.filter((match) => match.roundName === "Quarter-final")
      .sort((a, b) => a.index - b.index);
    expect(qfs).toHaveLength(4);
    expect(qfs.map((match) => match.feeders)).toEqual([
      [{ group: "football-m-ga", rank: 1 }, { group: "football-m-gb", rank: 2 }],
      [{ group: "football-m-gb", rank: 1 }, { group: "football-m-ga", rank: 2 }],
      [{ group: "football-m-gc", rank: 1 }, { group: "football-m-gd", rank: 2 }],
      [{ group: "football-m-gd", rank: 1 }, { group: "football-m-gc", rank: 2 }],
    ]);
  });

  it("uses at least two qualification rounds and Top 8 playoffs for cricket from six tournament days", () => {
    const tournament = makeSchedule2Tournament(6, 16, 540, 980);
    for (const sport of tournament.sports) {
      sport.maleEnabled = sport.sportId === "cricket";
      sport.femaleEnabled = false;
      if (sport.sportId === "cricket") {
        sport.venues.male = [
          { id: "cricket-ground-a", name: "Cricket Ground A" },
          { id: "cricket-ground-b", name: "Cricket Ground B" },
        ];
      }
    }

    const result = generateSchedule2(tournament, 20261221);
    expect(result.success, result.error).toBe(true);
    expect(validateSchedule2(result.matches, tournament)).toEqual([]);

    const cricket = result.matches.filter((match) => match.sportId === "cricket");
    const summary = result.summary?.divisions.find((division) => division.sportId === "cricket");
    expect(summary?.format).toBe("qual_2_top8");
    expect(cricket.some((match) => match.roundName === "Round 1")).toBe(true);
    expect(cricket.some((match) => match.roundName === "Round 2")).toBe(true);
    expect(cricket.filter((match) => match.roundName === "Quarter-final")).toHaveLength(4);
    expect(cricket.filter((match) => match.roundName === "Semi-final")).toHaveLength(2);
    expect(cricket.filter((match) => match.roundName === "Final")).toHaveLength(1);
  });

  it("schedules women's badminton separately with shorter matches and fewer qualification rounds", () => {
    const tournament = makeSchedule2Tournament(7, 21, 540, 980);
    const badminton = tournament.sports.find((sport) => sport.sportId === "badminton")!;
    badminton.maleEnabled = true;
    badminton.femaleEnabled = true;
    badminton.matchDurationMinutes = 20;
    badminton.bufferMinutes = 5;
    badminton.venues.male = [
      { id: "badminton-m-1", name: "Men's Court 1" },
      { id: "badminton-m-2", name: "Men's Court 2" },
    ];
    badminton.venues.female = [
      { id: "badminton-f-1", name: "Women's Court 1" },
      { id: "badminton-f-2", name: "Women's Court 2" },
    ];

    const result = generateSchedule2(tournament, 20261222);
    expect(result.success, result.error).toBe(true);
    expect(validateSchedule2(result.matches, tournament)).toEqual([]);

    const womenMatches = result.matches.filter(
      (match) => match.sportId === "badminton" && match.gender === "female"
    );
    const menMatches = result.matches.filter(
      (match) => match.sportId === "badminton" && match.gender === "male"
    );
    const womenSummary = result.summary?.divisions.find(
      (division) => division.sportId === "badminton" && division.gender === "female"
    );

    expect(womenSummary?.format).toBe("qual_1_top4");
    expect(womenMatches.filter((match) => match.roundName === "Round 1")).toHaveLength(10);
    expect(womenMatches.some((match) => match.roundName === "Round 2")).toBe(false);
    expect(womenMatches.some((match) => match.roundName === "Quarter-final")).toBe(false);
    expect(womenMatches.filter((match) => match.roundName === "Semi-final")).toHaveLength(2);
    expect(womenMatches.filter((match) => match.roundName === "Final")).toHaveLength(1);
    expect(menMatches.length).toBeGreaterThan(0);
    expect(new Set(womenMatches.map((match) => match.end - match.start))).toEqual(new Set([15]));
    expect(new Set(menMatches.map((match) => match.end - match.start))).toEqual(new Set([20]));
  });

  it("creates a clash-free seven-day DCS gala with all six sports and real venue counts", () => {
    const tournament = makeSevenDayDcsGala();
    const result = generateSchedule2(tournament, 20261221);
    expect(result.success, result.error).toBe(true);
    expect(result.matches.length).toBeGreaterThan(100);
    expect(validateSchedule2(result.matches, tournament, { minRestFloor: 45 })).toEqual([]);
    expect(result.summary?.minAchievedRestMinutes ?? 0).toBeGreaterThanOrEqual(45);

    const expectedFormats: Array<[string, "male" | "female", string]> = [
      ["cricket", "male", "qual_2_top8"], ["cricket", "female", "qual_1_top4"],
      ["football", "male", "qual_2_top8"], ["basketball", "male", "qual_1_top8"],
      ["badminton", "male", "qual_2_top8"], ["badminton", "female", "qual_1_top4"],
      ["tugofwar", "male", "qual_1_top8"], ["tugofwar", "female", "qual_1_top4"],
      ["tabletennis", "male", "qual_1_top8"], ["tabletennis", "female", "qual_1_top4"],
    ];
    for (const [sportId, gender, format] of expectedFormats) {
      expect(
        result.summary?.divisions.find((division) => division.sportId === sportId && division.gender === gender)?.format,
        `${sportId} ${gender} format`
      ).toBe(format);
    }
    const expectedDivisions = [
      ["cricket", "male"], ["cricket", "female"],
      ["football", "male"], ["basketball", "male"],
      ["badminton", "male"], ["badminton", "female"],
      ["tugofwar", "male"], ["tugofwar", "female"],
      ["tabletennis", "male"], ["tabletennis", "female"],
    ];
    for (const [sportId, gender] of expectedDivisions) {
      expect(
        result.matches.some((match) => match.sportId === sportId && match.gender === gender),
        `missing ${sportId} ${gender} fixtures`
      ).toBe(true);
    }
    expect(result.matches.filter((match) => match.round === match.rounds - 1).every((match) => match.day === 7)).toBe(true);
    expect(result.matches.filter((match) => match.round < match.rounds - 1).every((match) => match.day < 7)).toBe(true);

    const mensBadminton = result.matches.filter(
      (match) => match.sportId === "badminton" && match.gender === "male"
    );
    expect(mensBadminton.filter((match) => match.roundName === "Round 1")).toHaveLength(12);
    expect(mensBadminton.filter((match) => match.roundName === "Round 2")).toHaveLength(12);
    expect(mensBadminton.some((match) => match.roundName === "Round 3")).toBe(false);
    expect(mensBadminton.filter((match) => match.roundName === "Quarter-final")).toHaveLength(4);
    expect(mensBadminton.filter((match) => match.roundName === "Semi-final")).toHaveLength(2);
    expect(mensBadminton.filter((match) => match.roundName === "Final")).toHaveLength(1);
    expect(new Set(mensBadminton.map((match) => match.end - match.start))).toEqual(new Set([15]));

    const mensCricket = result.matches.filter(
      (match) => match.sportId === "cricket" && match.gender === "male"
    );
    expect(mensCricket.filter((match) => match.roundName === "Quarter-final")).toHaveLength(4);

    const classMatches = new Map<string, Match[]>();
    for (const match of result.matches) {
      for (const teamId of [match.home, match.away]) {
        if (!teamId) continue;
        const classId = teamId.replace(/-[mf]$/, "");
        const list = classMatches.get(classId) ?? [];
        list.push(match);
        classMatches.set(classId, list);
      }
    }
    for (const [classId, matches] of classMatches) {
      const ordered = [...matches].sort((a, b) => absMin(a.day, a.start) - absMin(b.day, b.start));
      for (let index = 1; index < ordered.length; index++) {
        const gap = absMin(ordered[index].day, ordered[index].start) - absMin(ordered[index - 1].day, ordered[index - 1].end);
        expect(gap, `${classId} class-level rest gap`).toBeGreaterThanOrEqual(45);
      }
    }
  });

});
