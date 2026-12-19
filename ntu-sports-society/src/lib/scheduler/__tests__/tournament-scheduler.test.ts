import { describe, expect, it } from "vitest";
import { canScoreMatch } from "@/lib/auth/scorer-authorization";
import { getAllEnrichedMatches } from "@/lib/match-store";
import { getDefaultSportsConfig } from "@/lib/tournament-store";
import type { Tournament } from "@/lib/types";
import { formatTime12Hour } from "../constraints";
import { exchangeFixtureSlots, swapBracketTeam } from "../manual-edits";
import { Schedule } from "../plan";
import { simulateLive } from "../simulate";
import { buildTournamentScheduleConfig } from "../tournament-config";
import {
  generateTournamentSchedule,
} from "../tournament-scheduler";
import { getLatestDayByMatch } from "../tournament-placement";
import { validateSchedule } from "../validate";

function makeTournament(days: number, startMinutes = 600, endMinutes = 980): Tournament {
  const sports = getDefaultSportsConfig();
  for (const sport of sports) {
    if (sport.sportId === "badminton" || sport.sportId === "tabletennis") {
      sport.dayTimings = undefined;
      sport.genderDayTimings = undefined;
    }
  }
  return {
    id: "test-tournament",
    name: "Test tournament",
    session: "Test",
    status: "draft",
    days,
    startDate: "2026-10-20",
    dayTimings: Array.from({ length: days }, (_, index) => ({
      day: index + 1,
      startMinutes,
      endMinutes,
    })),
    sports,
    classes: ["class-a", "class-b", "class-c", "class-d"],
    announcementText: "",
    createdAt: "2026-10-15T00:00:00.000Z",
    updatedAt: "2026-10-15T00:00:00.000Z",
  };
}

describe("admin-configured tournament schedule", () => {
  it("allows finals and other knockout matches on the last day for tournaments of five days or fewer", () => {
    const tournament = makeTournament(4, 660, 960);
    const result = generateTournamentSchedule(tournament);

    expect(result.success).toBe(true);
    expect(result.matches.length).toBeGreaterThan(0);
    const lastDayMatches = result.matches.filter((match) => match.day === tournament.days);
    expect(lastDayMatches.some((match) => match.round === match.rounds - 1)).toBe(true);
    for (const match of result.matches) {
      const isFinal = match.round === match.rounds - 1;
      if (isFinal) {
        expect(match.day).toBe(tournament.days);
      }
      expect(match.start).toBeGreaterThanOrEqual(660);
      expect(match.end).toBeLessThanOrEqual(960);
    }
  });

  it("uses each tournament day's independently configured time window", () => {
    const tournament = makeTournament(4);
    tournament.dayTimings = [
      { day: 1, startMinutes: 600, endMinutes: 960 },
      { day: 2, startMinutes: 660, endMinutes: 1020 },
      { day: 3, startMinutes: 630, endMinutes: 990 },
      { day: 4, startMinutes: 720, endMinutes: 960 },
    ];

    const result = generateTournamentSchedule(tournament);

    expect(result.success).toBe(true);
    for (const match of result.matches) {
      const window = tournament.dayTimings[match.day - 1];
      expect(match.start).toBeGreaterThanOrEqual(window.startMinutes);
      expect(match.end).toBeLessThanOrEqual(window.endMinutes);
    }
  });

  it("produces the same seeded draw and placement for the same tournament when given a fixed seed", () => {
    const tournament = makeTournament(4);
    expect(generateTournamentSchedule(tournament, 2026)).toEqual(
      generateTournamentSchedule(tournament, 2026)
    );
  });

  it("produces randomized schedules across different generation runs", () => {
    const tournament = makeTournament(4);
    tournament.classes = ["c1", "c2", "c3", "c4", "c5", "c6", "c7", "c8"];
    const run1 = generateTournamentSchedule(tournament);
    const run2 = generateTournamentSchedule(tournament);
    expect(run1.success, run1.error).toBe(true);
    expect(run2.success, run2.error).toBe(true);
    const keys1 = run1.matches.map((m) => `${m.id}:${m.home}v${m.away}:${m.day}`).join(",");
    const keys2 = run2.matches.map((m) => `${m.id}:${m.home}v${m.away}:${m.day}`).join(",");
    expect(keys1).not.toEqual(keys2);
  });

  it("rejects an enabled division without a configured venue", () => {
    const tournament = makeTournament(4);
    tournament.sports[0].venues.male = [];

    const result = generateTournamentSchedule(tournament);

    expect(result.success).toBe(false);
    expect(result.matches).toEqual([]);
    expect(result.error).toContain("has no venue configured");
  });

  it("rejects a tournament duration that cannot separate preliminaries from finals", () => {
    const result = generateTournamentSchedule(makeTournament(1));

    expect(result.success).toBe(false);
    expect(result.matches).toEqual([]);
    expect(result.error).toContain("at least 2 tournament days");
  });

  it("does not report success by placing fixtures outside the configured time window", () => {
    const result = generateTournamentSchedule(makeTournament(3, 600, 620));

    expect(result.success).toBe(false);
    expect(result.matches).toEqual([]);
    expect(result.error).toContain("configured days, time windows");
  });

  it("respects per-sport daily starting and closing times", () => {
    const tournament = makeTournament(5, 540, 1020);
    // Configure sport day timings for cricket: Day 1 starts at 11:00 AM (660m), ends at 3:00 PM (900m)
    const cricket = tournament.sports.find((s) => s.sportId === "cricket")!;
    cricket.dayTimings = [
      { day: 1, startMinutes: 660, endMinutes: 900 },
      { day: 2, startMinutes: 600, endMinutes: 900 },
      { day: 3, startMinutes: 600, endMinutes: 900 },
      { day: 4, startMinutes: 600, endMinutes: 900 },
      { day: 5, startMinutes: 600, endMinutes: 900 },
    ];

    const result = generateTournamentSchedule(tournament, 2026);
    expect(result.success).toBe(true);

    const cricketMatchesDay1 = result.matches.filter(
      (m) => m.sportId === "cricket" && m.day === 1
    );
    expect(cricketMatchesDay1.length).toBeGreaterThan(0);
    for (const m of cricketMatchesDay1) {
      expect(m.start).toBeGreaterThanOrEqual(660);
      expect(m.end).toBeLessThanOrEqual(900);
    }
  });

  it("builds each sport and gender bracket from its own selected class pool", () => {
    const tournament = makeTournament(4);
    tournament.classes = ["class-a", "class-b", "class-c", "class-d"];
    for (const sport of tournament.sports) {
      sport.maleEnabled = sport.sportId === "cricket";
      sport.femaleEnabled = sport.sportId === "cricket";
      sport.classIds = {
        male: ["class-a", "class-b"],
        female: ["class-c", "class-d"],
      };
    }

    const result = generateTournamentSchedule(tournament, 2026);

    expect(result.success, result.error).toBe(true);
    for (const match of result.matches) {
      const selectedClassIds = match.gender === "male"
        ? tournament.sports.find((sport) => sport.sportId === match.sportId)!.classIds!.male!
        : tournament.sports.find((sport) => sport.sportId === match.sportId)!.classIds!.female!;
      for (const teamId of [match.home, match.away]) {
        if (teamId) {
          expect(selectedClassIds).toContain(teamId.replace(/-[mf]$/, ""));
        }
      }
    }
    expect(result.matches.some((match) => match.gender === "male" && match.home?.startsWith("class-c-"))).toBe(false);
    expect(result.matches.some((match) => match.gender === "female" && match.home?.startsWith("class-a-"))).toBe(false);
  });

  it("uses separate gender grounds and dedicates each day's first block to women in badminton and table tennis", () => {
    const configuredSports = getDefaultSportsConfig();
    for (const sportId of ["cricket", "football", "basketball", "tugofwar"]) {
      const sport = configuredSports.find((item) => item.sportId === sportId)!;
      expect(sport.venues.male).toHaveLength(1);
      expect(sport.venues.female).toHaveLength(1);
      expect(sport.venues.male[0].id).not.toBe(sport.venues.female[0].id);
    }
    for (const sportId of ["badminton", "tabletennis"]) {
      const sport = configuredSports.find((item) => item.sportId === sportId)!;
      expect(sport.venues.male).toHaveLength(2);
      expect(sport.venues.female.map((venue) => venue.id)).toEqual(
        sport.venues.male.map((venue) => venue.id)
      );
      expect(sport.dayTimings?.[0]).toMatchObject({ startMinutes: 840, endMinutes: 960 });
      expect(sport.genderDayTimings?.female?.[0]).toMatchObject({
        startMinutes: 840,
        endMinutes: 900,
      });
      expect(sport.genderDayTimings?.male?.[0]).toMatchObject({
        startMinutes: 900,
        endMinutes: 960,
      });
    }

    const tournament = makeTournament(4);
    tournament.classes = Array.from({ length: 4 }, (_, index) => `class-${index + 1}`);
    for (const sport of tournament.sports) {
      const enabled = sport.sportId === "badminton" || sport.sportId === "tabletennis";
      sport.maleEnabled = enabled;
      sport.femaleEnabled = enabled;
      if (enabled) {
        sport.dayTimings = Array.from({ length: tournament.days }, (_, index) => ({
          day: index + 1,
          startMinutes: 840,
          endMinutes: 960,
        }));
        sport.genderDayTimings = {
          female: Array.from({ length: tournament.days }, (_, index) => ({
            day: index + 1,
            startMinutes: 840,
            endMinutes: 900,
          })),
          male: Array.from({ length: tournament.days }, (_, index) => ({
            day: index + 1,
            startMinutes: 900,
            endMinutes: 960,
          })),
        };
      }
    }

    const result = generateTournamentSchedule(tournament, 20261107);

    expect(result.success, result.error).toBe(true);
    for (const sportId of ["badminton", "tabletennis"]) {
      for (const match of result.matches.filter((item) => item.sportId === sportId)) {
        expect(match.start).toBeGreaterThanOrEqual(match.gender === "female" ? 840 : 900);
        expect(match.end).toBeLessThanOrEqual(match.gender === "female" ? 900 : 960);
      }
      for (let day = 1; day <= tournament.days; day++) {
        const femaleMatches = result.matches.filter(
          (match) => match.sportId === sportId && match.gender === "female" && match.day === day
        );
        const maleMatches = result.matches.filter(
          (match) => match.sportId === sportId && match.gender === "male" && match.day === day
        );
        if (femaleMatches.length && maleMatches.length) {
          expect(Math.max(...femaleMatches.map((match) => match.end))).toBeLessThanOrEqual(
            Math.min(...maleMatches.map((match) => match.start))
          );
        }
      }
    }
    const { settings, sports } = buildTournamentScheduleConfig(tournament);
    const replay = simulateLive(new Schedule(sports, result.matches, settings), 20261107);
    for (const match of replay.schedule.matches.filter((item) =>
      item.venueId && (item.sportId === "badminton" || item.sportId === "tabletennis")
    )) {
      expect(match.start).toBeGreaterThanOrEqual(match.gender === "female" ? 840 : 900);
      expect(match.end).toBeLessThanOrEqual(match.gender === "female" ? 900 : 960);
    }
  });

  it("rejects overlapping women and men blocks for badminton or table tennis", () => {
    const tournament = makeTournament(4);
    const badminton = tournament.sports.find((sport) => sport.sportId === "badminton")!;
    badminton.genderDayTimings = {
      female: Array.from({ length: tournament.days }, (_, index) => ({
        day: index + 1,
        startMinutes: 840,
        endMinutes: 900,
      })),
      male: Array.from({ length: tournament.days }, (_, index) => ({
        day: index + 1,
        startMinutes: 895,
        endMinutes: 960,
      })),
    };

    const result = generateTournamentSchedule(tournament);

    expect(result.success).toBe(false);
    expect(result.error).toContain("women's matches must finish before men's matches start");
  });

  it("reports badminton capacity when 32 teams per gender cannot fit the six-day 2–4 PM blocks", () => {
    const tournament = makeTournament(6);
    tournament.classes = Array.from({ length: 32 }, (_, index) => `class-${index + 1}`);
    for (const sport of tournament.sports) {
      const enabled = sport.sportId === "badminton";
      sport.maleEnabled = enabled;
      sport.femaleEnabled = enabled;
      if (enabled) {
        sport.dayTimings = Array.from({ length: tournament.days }, (_, index) => ({
          day: index + 1,
          startMinutes: 840,
          endMinutes: 960,
        }));
        sport.genderDayTimings = {
          female: Array.from({ length: tournament.days }, (_, index) => ({
            day: index + 1,
            startMinutes: 840,
            endMinutes: 900,
          })),
          male: Array.from({ length: tournament.days }, (_, index) => ({
            day: index + 1,
            startMinutes: 900,
            endMinutes: 960,
          })),
        };
      }
    }

    const result = generateTournamentSchedule(tournament, 20261107);

    expect(result.success).toBe(false);
    expect(result.error).toContain("configured female block 2:00 PM-3:00 PM");
    expect(result.error).toContain("allowed through Day 2");
  }, 15000);

  it("balances preliminary match counts, includes cricket on Day 1, and reserves the final day for finals", () => {
    const tournament = makeTournament(6, 600, 980);
    tournament.classes = Array.from({ length: 31 }, (_, index) => `class-${index + 1}`);

    const result = generateTournamentSchedule(tournament, 2026);

    expect(result.success, result.error).toBe(true);
    const finals = result.matches.filter((match) => match.round === match.rounds - 1);
    expect(finals.length).toBeGreaterThan(0);
    expect(finals.every((match) => match.day === tournament.days)).toBe(true);
    expect(result.matches.filter((match) => match.day === tournament.days)).toHaveLength(finals.length);
    expect(result.matches.some((match) => match.sportId === "cricket" && match.day === 1)).toBe(true);

    const latestDayByMatch = getLatestDayByMatch(tournament, result.matches);
    for (const sport of tournament.sports) {
      const firstRoundMatches = result.matches.filter(
        (match) =>
          match.sportId === sport.sportId &&
          match.round === 0 &&
          match.round < match.rounds - 1
      );
      if (firstRoundMatches.length === 0) continue;

      const latestDay = Math.max(
        ...firstRoundMatches.map((match) => latestDayByMatch.get(match.id) ?? 1)
      );
      const target = Math.min(5, Math.floor(firstRoundMatches.length / latestDay));
      for (let day = 1; day <= latestDay; day++) {
        expect(
          firstRoundMatches.filter((match) => match.day === day).length,
          `${sport.sportId} should schedule at least ${target} first-round matches on Day ${day}`
        ).toBeGreaterThanOrEqual(target);
      }
    }

    const dailyCounts = Array.from({ length: tournament.days - 1 }, (_, index) =>
      result.matches.filter((match) => match.day === index + 1).length
    );
    expect(Math.max(...dailyCounts) - Math.min(...dailyCounts)).toBeLessThanOrEqual(21);
    expect(result.matches).toEqual(
      [...result.matches].sort((a, b) => a.day - b.day || a.start - b.start || a.id.localeCompare(b.id))
    );
  }, 15000);

  it("reserves a preliminary day for later rounds in a six-day, 31-class tournament", () => {
    const tournament = makeTournament(6, 600, 980);
    tournament.classes = Array.from({ length: 31 }, (_, index) => `class-${index + 1}`);

    const result = generateTournamentSchedule(tournament, 2026);

    expect(result.success, result.error).toBe(true);
    expect(result.matches.length).toBeGreaterThan(0);
    expect(result.matches.filter((match) => match.round === match.rounds - 1)
      .every((match) => match.day === tournament.days)).toBe(true);
  }, 20000);

  it("balances each playable sport and gender division toward five preliminary matches per day", () => {
    const tournament = makeTournament(6, 600, 980);
    tournament.classes = Array.from({ length: 31 }, (_, index) => `class-${index + 1}`);
    for (const sport of tournament.sports) {
      sport.maleEnabled = sport.sportId === "cricket";
      sport.femaleEnabled = false;
    }

    const result = generateTournamentSchedule(tournament, 20261216);

    expect(result.success, result.error).toBe(true);
    const cricketPreliminaries = result.matches.filter(
      (match) => match.sportId === "cricket" && match.gender === "male" && match.round < match.rounds - 1
    );
    expect(cricketPreliminaries.length).toBeGreaterThanOrEqual(25);
    for (let day = 1; day < tournament.days; day++) {
      expect(
        cricketPreliminaries.filter((match) => match.day === day).length,
        `Cricket male should have at least five preliminary matches on Day ${day}`
      ).toBeGreaterThanOrEqual(5);
    }
  }, 20000);

  it("keeps badminton feeder rounds schedulable in a 2:00-4:20 PM sport window", () => {
    const tournament = makeTournament(6, 600, 980);
    tournament.classes = Array.from({ length: 32 }, (_, index) => `class-${index + 1}`);
    for (const sport of tournament.sports) {
      sport.maleEnabled = sport.sportId === "badminton";
      sport.femaleEnabled = false;
      if (sport.sportId === "badminton") {
        sport.dayTimings = Array.from({ length: tournament.days }, (_, index) => ({
          day: index + 1,
          startMinutes: 840,
          endMinutes: 980,
        }));
      }
    }

    const result = generateTournamentSchedule(tournament, 20261107);

    expect(result.success, result.error).toBe(true);
    expect(result.matches.length).toBe(31);
    expect(result.matches.every((match) =>
      match.round === match.rounds - 1
        ? match.day === tournament.days
        : match.day < tournament.days
    )).toBe(true);
    const matchesById = new Map(result.matches.map((match) => [match.id, match]));
    for (const match of result.matches) {
      expect(match.start).toBeGreaterThanOrEqual(840);
      expect(match.end).toBeLessThanOrEqual(980);
      for (const feeder of match.feeders) {
        if ("match" in feeder) {
          const feederMatch = matchesById.get(feeder.match)!;
          const feederEnd = (feederMatch.day - 1) * 1440 + feederMatch.end;
          const matchStart = (match.day - 1) * 1440 + match.start;
          expect(matchStart - feederEnd).toBeGreaterThanOrEqual(60);
        }
      }
    }

    const bothGendersTournament: Tournament = {
      ...tournament,
      sports: tournament.sports.map((sport) =>
        sport.sportId === "badminton" ? { ...sport, femaleEnabled: true } : sport
      ),
    };
    const overCapacity = generateTournamentSchedule(bothGendersTournament, 20261107);
    expect(overCapacity.success).toBe(false);
    expect(overCapacity.error).toContain("allowed through Day 2");
    expect(overCapacity.error).toContain("check daily hours and venue availability");
  }, 30000);

  it("fits late badminton and table tennis bracket rounds inside 2–4 PM gender blocks", () => {
    const tournament = makeTournament(10, 600, 980);
    tournament.classes = Array.from({ length: 27 }, (_, index) => `class-${index + 1}`);
    for (const sport of tournament.sports) {
      const isRacketSport =
        sport.sportId === "badminton" || sport.sportId === "tabletennis";
      sport.maleEnabled = isRacketSport;
      sport.femaleEnabled = isRacketSport;
      if (!isRacketSport) continue;

      sport.dayTimings = Array.from({ length: tournament.days }, (_, index) => ({
        day: index + 1,
        startMinutes: 780,
        endMinutes: 960,
      }));
      sport.genderDayTimings = {
        female: Array.from({ length: tournament.days }, (_, index) => ({
          day: index + 1,
          startMinutes: 780,
          endMinutes: 840,
        })),
        male: Array.from({ length: tournament.days }, (_, index) => ({
          day: index + 1,
          startMinutes: 840,
          endMinutes: 960,
        })),
      };
    }

    const result = generateTournamentSchedule(tournament, 20261205);

    expect(result.success, result.error).toBe(true);
    expect(result.matches.length).toBe(104);
    const matchesById = new Map(result.matches.map((match) => [match.id, match]));
    for (const match of result.matches) {
      const isFemale = match.gender === "female";
      expect(match.start).toBeGreaterThanOrEqual(isFemale ? 780 : 840);
      expect(match.end).toBeLessThanOrEqual(isFemale ? 840 : 960);
      expect(match.round === match.rounds - 1).toBe(match.day === tournament.days);

      for (const feeder of match.feeders) {
        if (!("match" in feeder)) continue;
        const feederMatch = matchesById.get(feeder.match)!;
        const feederEnd = (feederMatch.day - 1) * 1440 + feederMatch.end;
        const matchStart = (match.day - 1) * 1440 + match.start;
        expect(matchStart - feederEnd).toBeGreaterThanOrEqual(60);
      }
    }

    for (const sportId of ["badminton", "tabletennis"]) {
      for (const gender of ["male", "female"] as const) {
        const genderSuffix = gender === "male" ? "-m" : "-f";
        for (const classId of tournament.classes) {
          const teamId = `${classId}${genderSuffix}`;
          const openingMatch = result.matches.find(
            (match) =>
              match.sportId === sportId &&
              match.gender === gender &&
              match.round === 0 &&
              (match.home === teamId || match.away === teamId)
          );
          const byeMatch = result.matches.find(
            (match) =>
              match.sportId === sportId &&
              match.gender === gender &&
              match.round === 1 &&
              match.feeders.some(
                (feeder) => "team" in feeder && feeder.team === teamId
              )
          );
          const firstPlayableMatch = openingMatch ?? byeMatch;
          expect(
            firstPlayableMatch && firstPlayableMatch.day <= 3,
            `${classId} (${gender}) should have its first ${sportId} match by Day 3`
          ).toBe(true);
        }
      }

      for (const gender of ["male", "female"] as const) {
        const firstRoundCount = result.matches.filter(
          (match) =>
            match.sportId === sportId &&
            match.gender === gender &&
            match.round === 0 &&
            match.round < match.rounds - 1
        ).length;
        const dailyTarget = Math.max(1, Math.min(5, Math.floor(firstRoundCount / 3)));
        const dailyCounts = Array.from({ length: 3 }, (_, index) =>
          result.matches.filter(
            (match) =>
              match.sportId === sportId &&
              match.gender === gender &&
              match.round === 0 &&
              match.round < match.rounds - 1 &&
              match.day === index + 1
          ).length
        );
        expect(
          Math.min(...dailyCounts),
          `${sportId} ${gender} first-round matches by day: ${dailyCounts.join(", ")}`
        ).toBeGreaterThanOrEqual(dailyTarget);
        expect(Math.max(...dailyCounts) - Math.min(...dailyCounts)).toBeLessThanOrEqual(1);
      }
      expect(result.matches.filter(
        (match) =>
          match.sportId === sportId &&
          match.round === 0 &&
          match.round < match.rounds - 1
      ).every((match) => match.day <= 3)).toBe(true);
    }

    const { settings, sports } = buildTournamentScheduleConfig(tournament);
    expect(settings.minRest).toBe(60);
    expect(validateSchedule(result.matches, sports, settings)).toEqual([]);
  }, 30000);

  it("generates a full 32-class schedule across all enabled sports and genders in memory", () => {
    const tournament = makeTournament(6, 540, 1020);
    tournament.classes = Array.from({ length: 32 }, (_, index) => `class-${index + 1}`);
    tournament.sports.forEach((sport, index) => {
      sport.maleEnabled = true;
      sport.femaleEnabled = true;
      sport.dayTimings = Array.from({ length: tournament.days }, (_, dayIndex) => ({
        day: dayIndex + 1,
        startMinutes: 540 + index * 10,
        endMinutes: 1020 - index * 10,
      }));
    });

    const result = generateTournamentSchedule(tournament, 20261107);

    expect(result.success, result.error).toBe(true);
    expect(result.matches.length).toBeGreaterThan(300);
    const finals = result.matches.filter((match) => match.round === match.rounds - 1);
    expect(finals).toHaveLength(12);
    expect(result.matches.filter((match) => match.day === tournament.days)).toEqual(finals);
    for (const sport of tournament.sports) {
      for (const gender of ["male", "female"] as const) {
        const openingMatches = result.matches.filter(
          (match) =>
            match.sportId === sport.sportId &&
            match.gender === gender &&
            match.round === 0 &&
            match.round < match.rounds - 1
        );
        expect(openingMatches.length).toBeGreaterThan(0);
        expect(openingMatches.every((match) => match.day <= 3)).toBe(true);

        const teamsPlayed = new Set(
          openingMatches.flatMap((match) => [match.home, match.away]).filter(Boolean)
        );
        for (const classId of tournament.classes) {
          expect(
            teamsPlayed.has(`${classId}-${gender === "male" ? "m" : "f"}`),
            `${classId} (${gender}) should play ${sport.name} by Day 3`
          ).toBe(true);
        }
      }
    }
    for (const match of result.matches) {
      const sport = tournament.sports.find((item) => item.sportId === match.sportId)!;
      const timing = sport.dayTimings!.find((item) => item.day === match.day)!;
      expect(match.start).toBeGreaterThanOrEqual(timing.startMinutes);
      expect(match.end).toBeLessThanOrEqual(timing.endMinutes);
    }
  }, 60000);

  it("covers every 31-class team's Round of 32 or first-round bye in the first three days", () => {
    const tournament = makeTournament(6, 540, 1020);
    tournament.classes = Array.from({ length: 31 }, (_, index) => `class-${index + 1}`);
    tournament.sports.forEach((sport) => {
      sport.maleEnabled = true;
      sport.femaleEnabled = true;
      sport.classIds = {
        male: tournament.classes,
        female: tournament.classes,
      };
    });

    const result = generateTournamentSchedule(tournament, 20261107);

    expect(result.success, result.error).toBe(true);
    for (const sport of tournament.sports) {
      for (const gender of ["male", "female"] as const) {
        for (const classId of tournament.classes) {
          const teamId = `${classId}-${gender === "male" ? "m" : "f"}`;
          const openingMatch = result.matches.find(
            (match) =>
              match.sportId === sport.sportId &&
              match.gender === gender &&
              match.round === 0 &&
              (match.home === teamId || match.away === teamId)
          );
          const byeMatch = result.matches.find(
            (match) =>
              match.sportId === sport.sportId &&
              match.gender === gender &&
              match.round === 1 &&
              match.feeders.some((feeder) => "team" in feeder && feeder.team === teamId)
          );
          const firstPlayableMatch = openingMatch ?? byeMatch;

          expect(
            firstPlayableMatch && firstPlayableMatch.day <= 3,
            `${classId} (${gender}) should play ${sport.name} by Day 3`
          ).toBe(true);
        }
      }
    }

    expect(validateSchedule(result.matches, buildTournamentScheduleConfig(tournament).sports, buildTournamentScheduleConfig(tournament).settings)).toEqual([]);
  }, 60000);

  it("runs every enabled sport and gender through a complete live tournament with independent hours", () => {
    const tournament = makeTournament(6, 540, 1020);
    tournament.classes = Array.from({ length: 48 }, (_, index) => `class-${index + 1}`);
    tournament.sports.forEach((sport, index) => {
      sport.maleEnabled = true;
      sport.femaleEnabled = true;
      sport.classIds = {
        male: Array.from({ length: 4 }, (_, teamIndex) => `class-${index * 8 + teamIndex + 1}`),
        female: Array.from({ length: 4 }, (_, teamIndex) => `class-${index * 8 + teamIndex + 5}`),
      };
      sport.dayTimings = Array.from({ length: tournament.days }, (_, dayIndex) => ({
        day: dayIndex + 1,
        startMinutes: 540 + index * 10,
        endMinutes: 1020 - index * 10,
      }));
    });

    const generated = generateTournamentSchedule(tournament, 20261107);

    expect(generated.success, generated.error).toBe(true);
    expect(generated.matches.length).toBeGreaterThan(30);
    const assignedFixtures = getAllEnrichedMatches(true, generated.matches).map((match) => ({
      ...match,
      assignment: {
        matchId: match.id,
        umpireId: `${match.sportId}-umpire`,
        umpireName: `${match.sportId} test umpire`,
        umpireEmail: `${match.sportId}-umpire@example.test`,
        task: "Match Umpire & Live Scorer",
        rules: "Test assignment",
        updatedAt: "2026-11-07T00:00:00.000Z",
      },
    }));
    for (const sport of tournament.sports) {
      const fixture = assignedFixtures.find((match) => match.sportId === sport.sportId)!;
      expect(canScoreMatch({
        role: "head",
        email: `${sport.sportId}-head@example.test`,
        sportId: sport.sportId,
      }, fixture.id, assignedFixtures)).toBe(true);
      expect(canScoreMatch({
        role: "head",
        email: "other-head@example.test",
        sportId: "another-sport",
      }, fixture.id, assignedFixtures)).toBe(false);
      expect(canScoreMatch({
        role: "scorer",
        email: `${sport.sportId}-umpire@example.test`,
      }, fixture.id, assignedFixtures)).toBe(true);
    }

    for (const match of generated.matches) {
      const sportIndex = tournament.sports.findIndex((sport) => sport.sportId === match.sportId);
      const sportTiming = tournament.sports[sportIndex].dayTimings!.find(
        (timing) => timing.day === match.day
      )!;
      expect(match.start).toBeGreaterThanOrEqual(sportTiming.startMinutes);
      expect(match.end).toBeLessThanOrEqual(sportTiming.endMinutes);
    }

    const plannerSports = tournament.sports.map((sport) => ({
      id: sport.sportId,
      name: sport.name,
      minutes: sport.matchDurationMinutes,
      buffer: sport.bufferMinutes,
      venues: sport.venues,
      startDay: [1, 1, 1, 1, 1] as [number, number, number, number, number],
      dayWindows: sport.dayTimings!.map((timing) => ({
        day: timing.day,
        start: timing.startMinutes,
        end: timing.endMinutes,
      })),
    }));
    const { settings } = buildTournamentScheduleConfig(tournament);
    const replay = simulateLive(
      new Schedule(plannerSports, generated.matches, settings),
      20261107
    );

    expect(replay.unresolved).toBe(0);
    expect(replay.notPlayed).toBe(0);
    expect(replay.late).toBe(0);
    expect(replay.violations).toEqual([]);
    expect(replay.lastDay).toBe(tournament.days);
    expect(replay.schedule.matches.every((match) => match.status === "finished" && match.winner)).toBe(true);
    expect(new Set(replay.schedule.matches.map((match) => match.sportId))).toEqual(
      new Set(tournament.sports.map((sport) => sport.sportId))
    );
    expect(new Set(replay.schedule.matches.map((match) => match.gender))).toEqual(
      new Set(["male", "female"])
    );
  }, 60000);

  it("advances a bye team through its scheduled final during live replay", () => {
    const tournament = makeTournament(4);
    tournament.classes = ["class-a", "class-b", "class-c"];
    for (const sport of tournament.sports) {
      sport.maleEnabled = sport.sportId === "badminton";
      sport.femaleEnabled = false;
      if (sport.sportId === "badminton") {
        sport.classIds = { male: tournament.classes };
      }
    }

    const generated = generateTournamentSchedule(tournament, 20261107);
    expect(generated.success, generated.error).toBe(true);

    const sport = tournament.sports.find((item) => item.sportId === "badminton")!;
    const { settings, sports } = buildTournamentScheduleConfig(tournament);
    const replay = simulateLive(
      new Schedule(sports, generated.matches, settings),
      20261107
    );

    expect(replay.unresolved).toBe(0);
    expect(replay.notPlayed).toBe(0);
    expect(replay.schedule.matches).toHaveLength(2);
    expect(replay.schedule.matches.every((match) => match.status === "finished" && match.winner)).toBe(true);
    expect(replay.schedule.matches.find((match) => match.round === match.rounds - 1)?.day).toBe(
      tournament.days
    );
    expect(sport.classIds?.male).toEqual(tournament.classes);
  });

  it("reciprocally exchanges first-round teams and updates their bracket feeders", () => {
    const tournament = makeTournament(4);
    tournament.classes = Array.from({ length: 8 }, (_, index) => `class-${index + 1}`);
    const generated = generateTournamentSchedule(tournament, 2026);
    expect(generated.success).toBe(true);

    const cricketMatches = generated.matches.filter(
      (match) => match.sportId === "cricket" && match.gender === "male" && match.round === 0
    );
    const target = cricketMatches[0];
    const other = cricketMatches.find((match) => match.id !== target.id)!;
    const currentTeam = target.away!;
    const replacementTeam = other.home!;

    const result = swapBracketTeam(generated.matches, target.id, "away", replacementTeam);

    expect(result.success).toBe(true);
    if (!result.success) return;
    expect(result.matches.find((match) => match.id === target.id)?.away).toBe(replacementTeam);
    expect(result.matches.find((match) => match.id === other.id)?.home).toBe(currentTeam);
    expect(result.matches.find((match) => match.id === target.id)?.feeders[1]).toEqual({ team: replacementTeam });
    expect(result.matches.find((match) => match.id === other.id)?.feeders[0]).toEqual({ team: currentTeam });
  });

  it("can exchange schedule slots between two unplayed first-round fixtures", () => {
    const tournament = makeTournament(4);
    tournament.classes = Array.from({ length: 8 }, (_, index) => `class-${index + 1}`);
    const generated = generateTournamentSchedule(tournament, 2026);
    expect(generated.success).toBe(true);

    const fixtures = generated.matches.filter(
      (match) => match.sportId === "cricket" && match.gender === "male" && match.round === 0
    );
    const first = fixtures[0];
    const second = fixtures[1];
    const exchanged = exchangeFixtureSlots(generated.matches, first.id, second.id);

    expect(exchanged).not.toBeNull();
    expect(exchanged?.find((match) => match.id === first.id)).toMatchObject({
      home: first.home,
      away: first.away,
      day: second.day,
      start: second.start,
      end: second.end,
      venueId: second.venueId,
    });
    expect(exchanged?.find((match) => match.id === second.id)).toMatchObject({
      home: second.home,
      away: second.away,
      day: first.day,
      start: first.start,
      end: first.end,
      venueId: first.venueId,
    });
  });

  it("does not allow team edits after a first-round match has started or finished", () => {
    const tournament = makeTournament(4);
    tournament.classes = Array.from({ length: 8 }, (_, index) => `class-${index + 1}`);
    const generated = generateTournamentSchedule(tournament, 2026);
    expect(generated.success).toBe(true);
    const matches = generated.matches.map((match, index) =>
      index === 0 ? { ...match, status: "finished" as const, winner: match.home } : match
    );
    const target = matches[0];
    const replacement = matches.find((match) => match.id !== target.id && match.sportId === target.sportId && match.gender === target.gender)!.home!;

    expect(swapBracketTeam(matches, target.id, "away", replacement)).toMatchObject({
      success: false,
      error: "Only unplayed direct-team matches can have teams changed.",
    });
  });

  it("formats match times in 12-hour AM/PM form", () => {
    expect(formatTime12Hour(0)).toBe("12:00 AM");
    expect(formatTime12Hour(780)).toBe("1:00 PM");
    expect(formatTime12Hour(1439)).toBe("11:59 PM");
  });
});
