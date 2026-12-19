import { describe, expect, it } from "vitest";
import { resolveSwappedFixtureConflicts, swapBracketTeam } from "../manual-edits";
import type { Match, Tournament } from "../../types";

function makeTournament(): Tournament {
  const dayTimings = [
    { day: 1, startMinutes: 540, endMinutes: 960 },
    { day: 2, startMinutes: 540, endMinutes: 960 },
  ];
  return {
    id: "t-swap",
    name: "Swap Test",
    session: "2026",
    startDate: "2026-12-21",
    endDate: "2026-12-22",
    days: 2,
    dayTimings,
    status: "registration",
    classes: ["bscs-7a", "bscs-5b", "ai-7", "se-5"],
    sports: [
      {
        sportId: "cricket",
        name: "Cricket",
        maleEnabled: true,
        femaleEnabled: false,
        matchDurationMinutes: 40,
        bufferMinutes: 5,
        venues: { male: [{ id: "cricket-a", name: "Cricket Ground A" }], female: [] },
        dayTimings,
      },
      {
        sportId: "basketball",
        name: "Basketball",
        maleEnabled: true,
        femaleEnabled: false,
        matchDurationMinutes: 25,
        bufferMinutes: 5,
        venues: { male: [{ id: "bball-a", name: "Basketball Court" }], female: [] },
        dayTimings,
      },
      {
        sportId: "tugofwar",
        name: "Tug of War",
        maleEnabled: true,
        femaleEnabled: false,
        matchDurationMinutes: 10,
        bufferMinutes: 5,
        venues: { male: [{ id: "tow-a", name: "Lawn" }], female: [] },
        dayTimings,
      },
    ],
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z",
  };
}

function hasTeamOverlap(matches: Match[]): boolean {
  for (let i = 0; i < matches.length; i++) {
    for (let j = i + 1; j < matches.length; j++) {
      const a = matches[i];
      const b = matches[j];
      if (a.day !== b.day) continue;
      if (a.end <= b.start || a.start >= b.end) continue;
      const aTeams = [a.home, a.away].filter(Boolean);
      const bTeams = [b.home, b.away].filter(Boolean);
      if (aTeams.some((t) => bTeams.includes(t))) return true;
    }
  }
  return false;
}

describe("manual opponent swapping with automatic conflict resolution", () => {
  it("resolves cross-sport overlaps when swapping opponents across two matches", () => {
    const tournament = makeTournament();
    const matches: Match[] = [
      {
        id: "s2-cricket-m-q-r1-m04",
        sportId: "cricket",
        gender: "male",
        round: 0,
        rounds: 2,
        roundName: "Round 1",
        index: 0,
        day: 1,
        start: 765,
        end: 805,
        venueId: "cricket-a",
        home: "bscs-7a-m",
        away: "bscs-5b-m",
        feeders: [{ team: "bscs-7a-m" }, { team: "bscs-5b-m" }],
        status: "scheduled",
        winner: null,
      },
      {
        id: "s2-cricket-m-q-r1-m10",
        sportId: "cricket",
        gender: "male",
        round: 0,
        rounds: 2,
        roundName: "Round 1",
        index: 1,
        day: 1,
        start: 855,
        end: 895,
        venueId: "cricket-a",
        home: "se-5-m",
        away: "ai-7-m",
        feeders: [{ team: "se-5-m" }, { team: "ai-7-m" }],
        status: "scheduled",
        winner: null,
      },
      {
        id: "s2-basketball-m-q-r1-m13",
        sportId: "basketball",
        gender: "male",
        round: 0,
        rounds: 2,
        roundName: "Round 1",
        index: 0,
        day: 1,
        start: 765,
        end: 790,
        venueId: "bball-a",
        home: "ai-7-m",
        away: "se-5-m",
        feeders: [{ team: "ai-7-m" }, { team: "se-5-m" }],
        status: "scheduled",
        winner: null,
      },
      {
        id: "s2-tugofwar-m-q-r1-m09",
        sportId: "tugofwar",
        gender: "male",
        round: 0,
        rounds: 2,
        roundName: "Round 1",
        index: 0,
        day: 1,
        start: 860,
        end: 870,
        venueId: "tow-a",
        home: "bscs-5b-m",
        away: "bscs-7a-m",
        feeders: [{ team: "bscs-5b-m" }, { team: "bscs-7a-m" }],
        status: "scheduled",
        winner: null,
      },
    ];

    const swap = swapBracketTeam(matches, "s2-cricket-m-q-r1-m04", "away", "ai-7-m");
    expect(swap.success).toBe(true);
    if (!swap.success) return;

    // Swapping alone causes cross-sport overlaps for ai-7-m and bscs-5b-m
    expect(hasTeamOverlap(swap.matches)).toBe(true);

    const resolved = resolveSwappedFixtureConflicts({
      matches: swap.matches,
      primaryMatchId: "s2-cricket-m-q-r1-m04",
      secondaryMatchId: swap.affectedMatchId,
      tournament,
      isValid: (candidate) => !hasTeamOverlap(candidate),
    });

    expect(resolved).not.toBeNull();
    expect(hasTeamOverlap(resolved!.matches)).toBe(false);

    const m04 = resolved!.matches.find((m) => m.id === "s2-cricket-m-q-r1-m04")!;
    const m10 = resolved!.matches.find((m) => m.id === "s2-cricket-m-q-r1-m10")!;
    expect([m04.home, m04.away]).toEqual(["bscs-7a-m", "ai-7-m"]);
    expect([m10.home, m10.away]).toEqual(["se-5-m", "bscs-5b-m"]);
  });
});
