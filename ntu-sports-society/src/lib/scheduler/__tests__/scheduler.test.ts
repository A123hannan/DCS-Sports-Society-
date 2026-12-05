import { describe, expect, it } from "vitest";
import rawSchedule from "@/data/schedule.generated.json";
import sportsJson from "@/data/sports.json";
import settingsJson from "@/data/settings.json";
import type { Match, Settings, Sport } from "@/lib/types";
import {
  buildBracket,
  checkFeasibility,
  isTeamOk,
  rng,
  Schedule,
  simulateLive,
  validateSchedule,
} from "../index";

const sports = sportsJson as Sport[];
const settings = settingsJson as Settings;
const scheduleMatches = rawSchedule.matches as Match[];

describe("Golden Tests: Scheduler Engine (G1 to G8)", () => {
  // G1: Rest boundary check
  it("G1: Rest boundary check (11:39 vs 11:40 with 60m rest)", () => {
    const cricketMatch1: Match = {
      id: "cricket-m-r1-m01",
      sportId: "cricket",
      gender: "male",
      round: 0,
      rounds: 5,
      roundName: "Round of 32",
      index: 0,
      feeders: [{ team: "bscs-1a-m" }, { team: "bscs-1b-m" }],
      home: "bscs-1a-m",
      away: "bscs-1b-m",
      venueId: "cricket-a",
      day: 1,
      start: 600, // 10:00
      end: 640,   // 10:40 (duration 40m)
      status: "finished",
      winner: "bscs-1a-m",
    };

    // Match 2 starts at 11:39 (699 min). Gap is 699 - 640 = 59 min (< 60 min)
    const testMatchViolating: Match = {
      id: "football-m-r1-m01",
      sportId: "football",
      gender: "male",
      round: 0,
      rounds: 5,
      roundName: "Round of 32",
      index: 0,
      feeders: [{ team: "bscs-1a-m" }, { team: "cet-1a-m" }],
      home: "bscs-1a-m",
      away: "cet-1a-m",
      venueId: "football-1",
      day: 1,
      start: 699, // 11:39
      end: 729,
      status: "scheduled",
      winner: null,
    };

    // Match 2 starts at 11:40 (700 min). Gap is 700 - 640 = 60 min (>= 60 min)
    const testMatchPassing: Match = {
      ...testMatchViolating,
      start: 700, // 11:40
      end: 730,
    };

    const cfg: Settings = { ...settings, minRest: 60, crossRest: 60 };

    const passesViolating = isTeamOk(
      "bscs-1a-m",
      testMatchViolating,
      1,
      699,
      729,
      [cricketMatch1],
      cfg
    );
    expect(passesViolating).toBe(false);

    const violations = validateSchedule(
      [cricketMatch1, testMatchViolating],
      sports,
      cfg
    );
    expect(violations.some((v) => v.rule === "H2")).toBe(true);

    const passesPassing = isTeamOk(
      "bscs-1a-m",
      testMatchPassing,
      1,
      700,
      730,
      [cricketMatch1],
      cfg
    );
    expect(passesPassing).toBe(true);

    const violationsPassing = validateSchedule(
      [cricketMatch1, testMatchPassing],
      sports,
      cfg
    );
    expect(violationsPassing.some((v) => v.rule === "H2")).toBe(false);
  });

  // G2: Team clash across sports (H1)
  it("G2: Detects same team in overlapping matches across two sports (H1)", () => {
    const matchA: Match = {
      id: "cricket-m-r1-m01",
      sportId: "cricket",
      gender: "male",
      round: 0,
      rounds: 5,
      roundName: "Round of 32",
      index: 0,
      feeders: [{ team: "se-3a-m" }, { team: "ai-3a-m" }],
      home: "se-3a-m",
      away: "ai-3a-m",
      venueId: "cricket-a",
      day: 2,
      start: 660, // 11:00
      end: 700,   // 11:40
      status: "scheduled",
      winner: null,
    };

    const matchB: Match = {
      id: "tabletennis-m-r1-m01",
      sportId: "tabletennis",
      gender: "male",
      round: 0,
      rounds: 5,
      roundName: "Round of 32",
      index: 0,
      feeders: [{ team: "se-3a-m" }, { team: "cet-3a-m" }],
      home: "se-3a-m",
      away: "cet-3a-m",
      venueId: "tt-1",
      day: 2,
      start: 680, // 11:20 (overlaps with matchA)
      end: 690,
      status: "scheduled",
      winner: null,
    };

    const violations = validateSchedule([matchA, matchB], sports, settings);
    const h1Violations = violations.filter((v) => v.rule === "H1");
    expect(h1Violations.length).toBeGreaterThan(0);
    expect(h1Violations[0].message).toContain("se-3a-m");
  });

  // G3: The checked-in sample predates the finals-only rule.
  it("G3: identifies finals-day violations in the legacy 2026 sample plan", () => {
    expect(scheduleMatches.length).toBe(360);
    expect(rawSchedule.teams.length).toBe(62);

    const violations = validateSchedule(scheduleMatches, sports, rawSchedule.config);
    expect(violations.length).toBeGreaterThan(0);
    expect(violations.every((violation) => violation.rule === "F2")).toBe(true);
  });

  // G4: Cricket grounds & day allocation constraints
  it("G4: Cricket grounds and day allocation constraints", () => {
    const cricketMatches = scheduleMatches.filter((m) => m.sportId === "cricket");
    expect(cricketMatches.length).toBe(60); // 30 matches per gender

    for (const m of cricketMatches) {
      if (m.gender === "male") {
        expect(m.venueId).toBe("cricket-a");
      } else {
        expect(m.venueId).toBe("cricket-b");
      }

      // Check day gating: Final (round 4) must be on Day 5
      if (m.round === 4) {
        expect(m.roundName).toBe("Final");
        expect(m.day).toBe(5);
      }
      // Round 0 (R32) must be Day 1 or 2
      if (m.round === 0) {
        expect([1, 2]).toContain(m.day);
      }
    }
  });

  // G5: Match durations match spec
  it("G5: Match durations match spec", () => {
    const expectedDurations: Record<string, number> = {
      cricket: 40,
      football: 30,
      basketball: 25,
      badminton: 20,
      tugofwar: 10,
      tabletennis: 10,
    };

    for (const sport of sports) {
      expect(sport.minutes).toBe(expectedDurations[sport.id]);
    }

    for (const m of scheduleMatches) {
      const expected = expectedDurations[m.sportId];
      expect(m.end - m.start).toBe(expected);
    }
  });

  // G6: The legacy plan cannot always complete inside the configured event span.
  it("G6: reports unresolved fixtures instead of placing them on the finals day", () => {
    const planner = new Schedule(sports, scheduleMatches, rawSchedule.config);

    for (let s = 1001; s <= 1005; s++) {
      const result = simulateLive(planner, s);
      expect(result.unresolved).toBeGreaterThan(0);
      expect(result.unresolvedMatchIds).toHaveLength(result.unresolved);
      expect(result.schedule.matches.every((match) =>
        !match.venueId || match.round === match.rounds - 1 || match.day !== rawSchedule.config.days
      )).toBe(true);
      expect(result.violations).toHaveLength(0);
      expect(result.schedule.matches.length).toBe(360);
    }
  });

  // G7: crossRest = 30 finishes 100% by Day 5
  it("G7: crossRest = 30 simulation finishes 100% by Day 5", () => {
    const config30: Settings = { ...rawSchedule.config, crossRest: 30 };
    const planner30 = new Schedule(sports, scheduleMatches, config30);

    for (let s = 1001; s <= 1005; s++) {
      const result = simulateLive(planner30, s);
      expect(result.lastDay).toBeLessThanOrEqual(5);
      expect(result.late).toBe(0);
      expect(result.violations).toHaveLength(0);
    }
  });

  // G8: Arbitrary team counts property test
  it("G8: buildBracket handles arbitrary team counts (2 to 40) cleanly", () => {
    const cricket = sports.find((s) => s.id === "cricket")!;

    for (let count = 2; count <= 40; count++) {
      const teamIds = Array.from({ length: count }, (_, i) => `team-${i + 1}`);
      const matches = buildBracket(cricket, "male", teamIds, rng(count * 17));

      // Single-elimination has exactly count - 1 matches
      expect(matches.length).toBe(count - 1);

      // Final match is the last match
      const finalMatch = matches[matches.length - 1];
      expect(finalMatch.roundName).toBe("Final");

      // Verify each match feeder is valid
      for (const m of matches) {
        expect(m.feeders).toHaveLength(2);
      }
    }
  });

  // Feasibility report check
  it("Feasibility checker verifies capacity", () => {
    const report = checkFeasibility(sports, 31, settings);
    expect(report.feasible).toBe(true);
    expect(report.totalMatchMinutes).toBeGreaterThan(0);
  });
});
