import { afterEach, describe, expect, it, vi } from "vitest";

const { loadPortalContent, getStoredMatches, getAllEnrichedMatches } = vi.hoisted(() => ({
  loadPortalContent: vi.fn(),
  getStoredMatches: vi.fn(),
  getAllEnrichedMatches: vi.fn(),
}));

vi.mock("@/lib/content-store", () => ({ loadPortalContent }));
vi.mock("@/lib/schedule-store", () => ({ getStoredMatches }));
vi.mock("@/lib/match-store", () => ({ getAllEnrichedMatches }));

import { GET } from "./route";

describe("GET /api/schedule", () => {
  afterEach(() => {
    vi.clearAllMocks();
  });

  it("does not expose fixtures when no tournament is live", async () => {
    loadPortalContent.mockReturnValue({
      tournament: { id: "tournament", name: "Hidden tournament", status: "upcoming", days: 6, dayTimings: [{ startTime: "10:00" }] },
    });
    getStoredMatches.mockReturnValue([{ id: "private-draft-fixture" }]);

    const response = await GET();

    expect(response.status).toBe(200);
    const data = await response.json();
    expect(data).toMatchObject({
      tournament: { status: "upcoming", days: 0 },
      matches: [],
    });
    expect(data.tournament.dayTimings).toBeUndefined();
    expect(getStoredMatches).not.toHaveBeenCalled();
  });

  it("returns only the stored admin-generated fixtures while the tournament is live", async () => {
    const matches = [{ id: "published-fixture", status: "scheduled", score: undefined, winner: null }];
    loadPortalContent.mockReturnValue({ tournament: { status: "live" } });
    getStoredMatches.mockReturnValue(matches);
    getAllEnrichedMatches.mockReturnValue([
      {
        id: "published-fixture",
        status: "finished",
        score: { home: 4, away: 2 },
        winner: "team-a",
      },
    ]);

    const response = await GET();

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toMatchObject({
      matches: [{ id: "published-fixture", status: "finished", score: { home: 4, away: 2 }, winner: "team-a" }],
    });
    expect(getStoredMatches).toHaveBeenCalledOnce();
    expect(getAllEnrichedMatches).toHaveBeenCalledOnce();
  });
});
