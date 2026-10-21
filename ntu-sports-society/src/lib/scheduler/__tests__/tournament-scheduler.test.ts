import { describe, expect, it } from "vitest";
import { getDefaultSportsConfig } from "@/lib/tournament-store";
import type { Tournament } from "@/lib/types";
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
    expect(run1.success).toBe(true);
    expect(run2.success).toBe(true);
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
});
