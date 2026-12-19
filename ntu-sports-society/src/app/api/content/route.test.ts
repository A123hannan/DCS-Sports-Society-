import { afterEach, describe, expect, it, vi } from "vitest";

const { loadPortalContent, getAllEnrichedMatches, hydrateMatchStoreFromSupabase, getStoredMatchesAsync } = vi.hoisted(() => ({
  loadPortalContent: vi.fn(),
  getAllEnrichedMatches: vi.fn(),
  hydrateMatchStoreFromSupabase: vi.fn(async () => {}),
  getStoredMatchesAsync: vi.fn(async () => null),
}));

vi.mock("@/lib/content-store", () => ({
  loadPortalContent,
  loadPortalContentAsync: vi.fn(async () => loadPortalContent()),
}));
vi.mock("@/lib/match-store", () => ({
  getAllEnrichedMatches,
  hydrateMatchStoreFromSupabase,
}));
vi.mock("@/lib/schedule-store", () => ({
  getStoredMatchesAsync,
}));

import { GET } from "./route";

describe("GET /api/content live broadcast data", () => {
  afterEach(() => {
    loadPortalContent.mockReset();
    getAllEnrichedMatches.mockReset();
  });

  it("never returns active broadcasts while the tournament is upcoming", async () => {
    loadPortalContent.mockReturnValue({
      tournament: { id: "tournament-1", name: "Sports Gala", status: "upcoming" },
    });
    getAllEnrichedMatches.mockReturnValue([{ id: "old-test-match", status: "live" }]);

    const response = await GET();
    const data = await response.json();

    expect(data.liveMatches).toEqual([]);
  });

  it("returns only active matches while the tournament is live", async () => {
    loadPortalContent.mockReturnValue({
      tournament: { id: "tournament-1", name: "Sports Gala", status: "live" },
    });
    getAllEnrichedMatches.mockReturnValue([
      { id: "active-match", status: "live" },
      { id: "scheduled-match", status: "scheduled" },
    ]);

    const response = await GET();
    const data = await response.json();

    expect(data.liveMatches.map((match: { id: string }) => match.id)).toEqual(["active-match"]);
  });
});
