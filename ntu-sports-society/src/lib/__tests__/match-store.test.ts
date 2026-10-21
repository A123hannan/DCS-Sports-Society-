import { afterEach, describe, expect, it, vi } from "vitest";
import type { Match } from "@/lib/types";

const { fileState, fsMock, getStoredMatches, loadPortalContent } = vi.hoisted(() => {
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
    loadPortalContent: vi.fn(() => ({ tournament: { status: "upcoming" } })),
  };
});

vi.mock("fs", () => ({ default: fsMock }));
vi.mock("@/lib/schedule-store", () => ({ getStoredMatches }));
vi.mock("@/lib/content-store", () => ({ loadPortalContent }));

import {
  getAllEnrichedMatches,
  getDependentMatchIds,
  resetMatchProgressForLaunch,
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
});
