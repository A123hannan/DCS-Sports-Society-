import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Match } from "@/lib/types";

const { fileState, fsMock, loadPortalContent } = vi.hoisted(() => {
  const state = { content: "" };
  return {
    fileState: state,
    fsMock: {
      existsSync: () => state.content.length > 0,
      readFileSync: () => state.content,
      writeFileSync: (_path: string, content: string) => {
        state.content = content;
      },
    },
    loadPortalContent: vi.fn(),
  };
});

vi.mock("fs", () => ({ default: fsMock }));
vi.mock("@/lib/content-store", () => ({ loadPortalContent }));

import {
  clearStoredMatches,
  getScheduleFingerprint,
  getStoredMatches,
  getStoredMatchesRaw,
  getStoredScheduleTournamentId,
  isScheduleGenerated,
  saveStoredMatches,
} from "@/lib/schedule-store";

const tournamentConfig = {
  id: "tournament-1",
  startDate: "2026-10-20",
  days: 3,
  dayTimings: [
    { day: 1, startTime: "10:00", endTime: "16:00" },
    { day: 2, startTime: "10:00", endTime: "16:00" },
    { day: 3, startTime: "10:00", endTime: "16:00" },
  ],
};

const fixture = { id: "fixture-1" } as Match;

describe("tournament-bound schedule store", () => {
  beforeEach(() => {
    fileState.content = "";
    loadPortalContent.mockReset();
    loadPortalContent.mockReturnValue({ tournament: tournamentConfig });
  });

  afterEach(() => {
    fileState.content = "";
    loadPortalContent.mockReset();
    loadPortalContent.mockReturnValue({ tournament: tournamentConfig });
  });

  it("does not load a legacy schedule without tournament configuration metadata", () => {
    fileState.content = JSON.stringify([fixture]);

    expect(getStoredMatches()).toEqual([]);
    expect(isScheduleGenerated()).toBe(false);
  });

  it("does not load a schedule generated for a different tournament configuration", () => {
    const otherConfig = { ...tournamentConfig, startDate: "2026-11-01" };
    fileState.content = JSON.stringify({
      matches: [fixture],
      generatedFor: getScheduleFingerprint(otherConfig),
    });

    expect(getStoredMatches()).toEqual([]);
    expect(isScheduleGenerated()).toBe(false);
  });

  it("loads fixtures generated for the current tournament configuration", () => {
    saveStoredMatches([fixture], getScheduleFingerprint(tournamentConfig));

    expect(getStoredMatches()).toEqual([fixture]);
    expect(isScheduleGenerated()).toBe(true);
  });

  it("matches fingerprints regardless of JSONB object key ordering", () => {
    const jsonbReorderedConfig = {
      ...tournamentConfig,
      dayTimings: tournamentConfig.dayTimings.map((t) => ({
        day: t.day,
        endTime: t.endTime,
        startTime: t.startTime,
      })),
    };
    const reorderedFingerprint = JSON.stringify({
      id: jsonbReorderedConfig.id,
      startDate: jsonbReorderedConfig.startDate,
      days: jsonbReorderedConfig.days,
      dayTimings: jsonbReorderedConfig.dayTimings,
    });
    saveStoredMatches([fixture], reorderedFingerprint);

    expect(isScheduleGenerated(getScheduleFingerprint(tournamentConfig))).toBe(true);
  });

  it("does not fall back to stale disk schedule after clearStoredMatches on a read-only filesystem", () => {
    fileState.content = JSON.stringify({
      matches: [{ ...fixture, status: "finished" }],
      generatedFor: getScheduleFingerprint(tournamentConfig),
    });
    const originalWrite = fsMock.writeFileSync;
    fsMock.writeFileSync = () => {
      throw new Error("EROFS: read-only file system");
    };
    try {
      clearStoredMatches();
      expect(getStoredMatchesRaw()).toEqual([]);
      expect(getStoredMatches()).toEqual([]);
      expect(isScheduleGenerated()).toBe(false);
      expect(getStoredScheduleTournamentId()).toBeNull();
    } finally {
      fsMock.writeFileSync = originalWrite;
    }
  });
});
