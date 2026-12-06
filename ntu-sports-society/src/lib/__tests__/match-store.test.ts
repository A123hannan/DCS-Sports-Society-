import { afterEach, describe, expect, it, vi } from "vitest";
import type { Match } from "@/lib/types";

const {
  fileState,
  fsMock,
  getStoredMatches,
  getStoredScheduleTournamentId,
  loadPortalContent,
} = vi.hoisted(() => {
  let _content = "";
  let _mtimeMs = 1;
  const state = {
    get content() {
      return _content;
    },
    set content(val: string) {
      _content = val;
      _mtimeMs += 1;
    },
    get mtimeMs() {
      return _mtimeMs;
    },
    set mtimeMs(val: number) {
      _mtimeMs = val;
    },
  };
  return {
    fileState: state,
    fsMock: {
      existsSync: () => state.content.length > 0,
      readFileSync: () => state.content,
      writeFileSync: (_path: string, content: string) => {
        state.content = content;
      },
      statSync: () => ({ mtimeMs: state.mtimeMs }),
    },
    getStoredMatches: vi.fn(() => [] as Match[]),
    getStoredScheduleTournamentId: vi.fn(() => "test-tournament"),
    loadPortalContent: vi.fn(() => ({ tournament: { status: "upcoming" } })),
  };
});

vi.mock("fs", () => ({ default: fsMock }));
vi.mock("@/lib/supabase-store", () => ({
  fetchMatchesStoreFromSupabase: vi.fn().mockResolvedValue(null),
  syncMatchesStoreToSupabase: vi.fn().mockResolvedValue(true),
}));
vi.mock("@/lib/schedule-store", () => ({
  getStoredMatches,
  getStoredMatchesRaw: getStoredMatches,
  getStoredScheduleTournamentId,
}));
vi.mock("@/lib/content-store", () => ({ loadPortalContent }));

import {
  getAllEnrichedMatches,
  getDependentMatchIds,
  hasAnyStartedMatch,
  isMatchLocked,
  resetMatchProgressForLaunch,
  setMatchAssignments,
  undoLastMatchUpdate,
} from "@/lib/match-store";

function makeMatch(id: string, feeders: Match["feeders"]): Match {
  return {
    id,
    sportId: "football",
    gender: "male",
    round: 1,
    rounds: 3,
    roundName: "Quarterfinal",
    index: 0,
    feeders,
    home: null,
    away: null,
    venueId: "court-a",
    day: 2,
    start: 600,
    end: 660,
    status: "scheduled",
    winner: null,
  };
}

describe("match result dependency rollback", () => {
  afterEach(() => {
    fileState.content = "";
    getStoredMatches.mockReset();
    loadPortalContent.mockReset();
    loadPortalContent.mockReturnValue({ tournament: { status: "upcoming" } });
  });

  it("keeps stale live scores out of the admin draft schedule before launch", () => {
    fileState.content = JSON.stringify({
      assignments: {},
      liveStates: {
        fixture: {
          status: "live",
          homeScore: 96,
          awayScore: 102,
          scoreNote: "Old test score",
          winner: "team-a",
          updatedAt: "2026-10-14T18:59:01.329Z",
        },
      },
      scoreHistory: {},
      scoreAudit: [],
    });

    const [fixture] = getAllEnrichedMatches(true, [
      makeMatch("fixture", [{ team: "home" }, { team: "away" }]),
    ]);

    expect(fixture).toMatchObject({
      status: "scheduled",
      winner: null,
      liveState: null,
    });
    expect(fixture.score).toBeUndefined();
  });

  it("keeps every preplanned round and labels unresolved teams by their feeder match", () => {
    const first = {
      ...makeMatch("round-32-1", [{ team: "class-a-m" }, { team: "class-b-m" }]),
      round: 0,
      roundName: "Round of 32",
      index: 4,
    };
    const second = {
      ...makeMatch("round-32-2", [{ team: "class-c-m" }, { team: "class-d-m" }]),
      round: 0,
      roundName: "Round of 32",
      index: 5,
    };
    const semifinal = {
      ...makeMatch("semi-final", [{ match: first.id }, { match: second.id }]),
      round: 1,
      roundName: "Semi-final",
      index: 0,
    };

    const fixtures = getAllEnrichedMatches(true, [first, second, semifinal]);
    const plannedSemifinal = fixtures.find((fixture) => fixture.id === semifinal.id);

    expect(fixtures).toHaveLength(3);
    expect(plannedSemifinal).toMatchObject({
      homeTeamId: null,
      homeTeamName: "Winner of Round of 32 Match 5",
      awayTeamId: null,
      awayTeamName: "Winner of Round of 32 Match 6",
    });
  });

  it("clears stale scoring progress on a fresh launch without removing assignments", () => {
    fileState.content = JSON.stringify({
      assignments: { fixture: { matchId: "fixture", umpireId: "u1" } },
      liveStates: { fixture: { status: "live", homeScore: 96, awayScore: 102 } },
      scoreHistory: { fixture: [{ previousState: {}, timestamp: "2026-10-14T18:59:01.329Z" }] },
      scoreAudit: [],
    });

    resetMatchProgressForLaunch();
    const saved = JSON.parse(fileState.content);

    expect(saved.assignments.fixture.umpireId).toBe("u1");
    expect(saved.liveStates).toEqual({});
    expect(saved.scoreHistory).toEqual({});
    expect(saved.scoreAudit.at(-1).action).toBe("tournament_reset");
  });

  it("locks a match after live scoring starts", () => {
    getStoredMatches.mockReturnValue([
      makeMatch("fixture", [{ team: "home" }, { team: "away" }]),
    ]);
    fileState.content = JSON.stringify({
      assignments: {},
      liveStates: {
        fixture: {
          status: "live",
          homeScore: 0,
          awayScore: 0,
          scoreNote: "",
          updatedAt: "2026-10-20T10:00:00.000Z",
        },
      },
      scoreHistory: {},
      scoreAudit: [],
    });

    expect(isMatchLocked("fixture")).toBe(true);
    expect(hasAnyStartedMatch("test-tournament")).toBe(true);
  });

  it("assigns one umpire to several matches in a single store update", () => {
    fileState.content = JSON.stringify({
      assignments: {},
      liveStates: {},
      scoreHistory: {},
      scoreAudit: [],
    });
    const assignments = setMatchAssignments(["fixture-a", "fixture-b"], {
      umpireId: "umpire-1",
      umpireName: "Test Umpire",
      umpireEmail: "umpire@example.com",
      task: "Match Umpire & Live Scorer",
      rules: "Standard rules",
    });
    const saved = JSON.parse(fileState.content);

    expect(assignments).toHaveLength(2);
    expect(saved.assignments["fixture-a"].umpireEmail).toBe("umpire@example.com");
    expect(saved.assignments["fixture-b"].umpireId).toBe("umpire-1");
    expect(saved.assignments["fixture-a"].updatedAt).toBe(saved.assignments["fixture-b"].updatedAt);
  });

  it("finds every downstream bracket fixture fed by a corrected result", () => {
    const matches = [
      makeMatch("semi-1", [{ match: "quarter-1" }, { match: "quarter-2" }]),
      makeMatch("final", [{ match: "semi-1" }, { match: "semi-2" }]),
      makeMatch("semi-2", [{ match: "quarter-3" }, { match: "quarter-4" }]),
    ];

    expect(getDependentMatchIds(matches, "quarter-1")).toEqual(["semi-1", "final"]);
  });

  it("restores the corrected result and clears every dependent result", () => {
    const matches = [
      makeMatch("semi-1", [{ match: "quarter-1" }, { match: "quarter-2" }]),
      makeMatch("final", [{ match: "semi-1" }, { match: "semi-2" }]),
    ];
    getStoredMatches.mockReturnValue(matches);
    fileState.content = JSON.stringify({
      assignments: {},
      liveStates: {
        "quarter-1": {
          status: "finished",
          homeScore: 4,
          awayScore: 2,
          scoreNote: "Winner: team-a",
          winner: "team-a",
          updatedAt: "2026-10-20T10:00:00.000Z",
        },
        "semi-1": {
          status: "finished",
          homeScore: 2,
          awayScore: 1,
          scoreNote: "Winner advanced",
          winner: "team-a",
          updatedAt: "2026-10-20T11:00:00.000Z",
        },
        final: {
          status: "live",
          homeScore: 1,
          awayScore: 0,
          scoreNote: "",
          updatedAt: "2026-10-20T12:00:00.000Z",
        },
      },
      scoreHistory: {
        "quarter-1": [
          {
            previousState: {
              status: "live",
              homeScore: 4,
              awayScore: 2,
              scoreNote: "",
              updatedAt: "2026-10-20T09:55:00.000Z",
            },
            timestamp: "2026-10-20T10:00:00.000Z",
          },
        ],
      },
      scoreAudit: [],
    });

    const restored = undoLastMatchUpdate("quarter-1");
    const saved = JSON.parse(fileState.content);

    expect(restored).toMatchObject({ status: "live", homeScore: 4, awayScore: 2 });
    expect(restored?.winner).toBeUndefined();
    expect(saved.liveStates["semi-1"]).toBeUndefined();
    expect(saved.liveStates.final).toBeUndefined();
    expect(saved.scoreAudit.map((entry: { action: string }) => entry.action)).toEqual([
      "downstream_reset",
      "downstream_reset",
      "undo",
    ]);
  });

  it("advances losers into Losers Bracket matches and resolves completed group standings", () => {
    loadPortalContent.mockReturnValue({ tournament: { status: "live" } });
    const matches: Match[] = [
      {
        ...makeMatch("wb-1", [{ team: "team-a-m" }, { team: "team-b-m" }]),
        home: "team-a-m",
        away: "team-b-m",
      },
      {
        ...makeMatch("wb-2", [{ team: "team-c-m" }, { team: "team-d-m" }]),
        home: "team-c-m",
        away: "team-d-m",
      },
      makeMatch("lb-1", [
        { match: "wb-1", outcome: "loser" },
        { match: "wb-2", outcome: "loser" },
      ]),
      {
        ...makeMatch("grp-1", [{ team: "team-a-m" }, { team: "team-b-m" }]),
        groupId: "football-m-ga",
        home: "team-a-m",
        away: "team-b-m",
      },
      {
        ...makeMatch("grp-2", [{ team: "team-b-m" }, { team: "team-c-m" }]),
        groupId: "football-m-ga",
        home: "team-b-m",
        away: "team-c-m",
      },
      {
        ...makeMatch("grp-3", [{ team: "team-a-m" }, { team: "team-c-m" }]),
        groupId: "football-m-ga",
        home: "team-a-m",
        away: "team-c-m",
      },
      makeMatch("grp-final", [
        { group: "football-m-ga", rank: 1 },
        { group: "football-m-ga", rank: 2 },
      ]),
    ];

    getStoredMatches.mockReturnValue(matches);
    fileState.content = JSON.stringify({
      assignments: {},
      liveStates: {
        "wb-1": { status: "finished", homeScore: 3, awayScore: 1, scoreNote: "", winner: "team-a-m", updatedAt: "2027-01-01T10:00:00.000Z" },
        "wb-2": { status: "finished", homeScore: 0, awayScore: 2, scoreNote: "", winner: "team-d-m", updatedAt: "2027-01-01T10:00:00.000Z" },
        "grp-1": { status: "finished", homeScore: 2, awayScore: 0, scoreNote: "", winner: "team-a-m", updatedAt: "2027-01-01T10:00:00.000Z" },
        "grp-2": { status: "finished", homeScore: 3, awayScore: 1, scoreNote: "", winner: "team-b-m", updatedAt: "2027-01-01T10:00:00.000Z" },
        "grp-3": { status: "finished", homeScore: 4, awayScore: 0, scoreNote: "", winner: "team-a-m", updatedAt: "2027-01-01T10:00:00.000Z" },
      },
      scoreHistory: {},
      scoreAudit: [],
    });

    const enriched = getAllEnrichedMatches(true, matches);
    const lb1 = enriched.find((m) => m.id === "lb-1");
    expect(lb1?.homeTeamId).toBe("team-b-m");
    expect(lb1?.awayTeamId).toBe("team-c-m");

    const grpFinal = enriched.find((m) => m.id === "grp-final");
    expect(grpFinal?.homeTeamId).toBe("team-a-m");
    expect(grpFinal?.awayTeamId).toBe("team-b-m");
    expect(getDependentMatchIds(matches, "grp-1")).toEqual(["grp-final"]);
  });
});
