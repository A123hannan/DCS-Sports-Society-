import { describe, expect, it } from "vitest";
import { getDefaultSportsConfig } from "@/lib/tournament-store";
import type { Tournament } from "@/lib/types";
import { formatTime12Hour } from "../constraints";
import { swapBracketTeam } from "../manual-edits";
import { generateTournamentSchedule } from "../tournament-scheduler";

function makeTournament(days: number, startMinutes = 600, endMinutes = 980): Tournament {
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
    sports: getDefaultSportsConfig(),
    classes: ["class-a", "class-b", "class-c", "class-d"],
    announcementText: "",
    createdAt: "2026-10-15T00:00:00.000Z",
    updatedAt: "2026-10-15T00:00:00.000Z",
  };
}

describe("admin-configured tournament schedule", () => {
  it("keeps all finals on the configured last day and every match within the daily time window", () => {
    const tournament = makeTournament(4, 660, 960);
    const result = generateTournamentSchedule(tournament);

    expect(result.success).toBe(true);
    expect(result.matches.length).toBeGreaterThan(0);
    for (const match of result.matches) {
      const isFinal = match.round === match.rounds - 1;
      expect(match.day === tournament.days).toBe(isFinal);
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

  it("balances preliminary match counts, includes cricket on Day 1, and reserves the final day for finals", () => {
    const tournament = makeTournament(5, 600, 980);
    tournament.classes = Array.from({ length: 31 }, (_, index) => `class-${index + 1}`);

    const result = generateTournamentSchedule(tournament, 2026);

    expect(result.success, result.error).toBe(true);
    const finals = result.matches.filter((match) => match.round === match.rounds - 1);
    expect(finals.length).toBeGreaterThan(0);
    expect(finals.every((match) => match.day === tournament.days)).toBe(true);
    expect(result.matches.filter((match) => match.day === tournament.days)).toHaveLength(finals.length);
    expect(result.matches.some((match) => match.sportId === "cricket" && match.day === 1)).toBe(true);

    const dailyCounts = Array.from({ length: tournament.days - 1 }, (_, index) =>
      result.matches.filter((match) => match.day === index + 1).length
    );
    expect(Math.max(...dailyCounts) - Math.min(...dailyCounts)).toBeLessThanOrEqual(20);
    expect(result.matches).toEqual(
      [...result.matches].sort((a, b) => a.day - b.day || a.start - b.start || a.id.localeCompare(b.id))
    );
  });

  it("reserves a preliminary day for later rounds in a six-day, 31-class tournament", () => {
    const tournament = makeTournament(6, 600, 980);
    tournament.classes = Array.from({ length: 31 }, (_, index) => `class-${index + 1}`);

    const result = generateTournamentSchedule(tournament, 2026);

    expect(result.success, result.error).toBe(true);
    expect(result.matches.length).toBeGreaterThan(0);
    expect(result.matches.filter((match) => match.round === match.rounds - 1)
      .every((match) => match.day === tournament.days)).toBe(true);
  }, 20000);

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
      error: "Only unplayed first-round matches can have teams changed.",
    });
  });

  it("formats match times in 12-hour AM/PM form", () => {
    expect(formatTime12Hour(0)).toBe("12:00 AM");
    expect(formatTime12Hour(780)).toBe("1:00 PM");
    expect(formatTime12Hour(1439)).toBe("11:59 PM");
  });
});
