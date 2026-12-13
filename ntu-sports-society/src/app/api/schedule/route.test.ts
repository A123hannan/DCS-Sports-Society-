import { afterEach, describe, expect, it, vi } from "vitest";

const {
  loadPortalContentAsync,
  getStoredMatchesAsync,
  getAllEnrichedMatches,
  hydrateMatchStoreFromSupabase,
  getClassPoolAsync,
  activateScheduledTournamentIfDue,
} = vi.hoisted(() => ({
  loadPortalContentAsync: vi.fn(),
  getStoredMatchesAsync: vi.fn(),
  getAllEnrichedMatches: vi.fn(),
  hydrateMatchStoreFromSupabase: vi.fn(),
  getClassPoolAsync: vi.fn(),
  activateScheduledTournamentIfDue: vi.fn(),
}));

vi.mock("@/lib/content-store", () => ({ loadPortalContentAsync }));
vi.mock("@/lib/schedule-store", () => ({ getStoredMatchesAsync }));
vi.mock("@/lib/match-store", () => ({
  getAllEnrichedMatches,
  hydrateMatchStoreFromSupabase,
}));
vi.mock("@/lib/class-pool-store", () => ({ getClassPoolAsync }));
vi.mock("@/lib/scheduled-tournament-launch", () => ({
  activateScheduledTournamentIfDue,
}));

import { GET } from "./route";

describe("GET /api/schedule", () => {
  afterEach(() => {
    vi.clearAllMocks();
  });

  it("does not expose fixtures when no tournament is live", async () => {
    activateScheduledTournamentIfDue.mockResolvedValue({
      status: "upcoming",
      launched: false,
    });
    loadPortalContentAsync.mockResolvedValue({
      tournament: { id: "tournament", name: "Hidden tournament", status: "upcoming", days: 6, dayTimings: [{ startTime: "10:00" }] },
    });
    getStoredMatchesAsync.mockResolvedValue([{ id: "private-draft-fixture" }]);
    getClassPoolAsync.mockResolvedValue([]);

    const response = await GET();

    expect(response.status).toBe(200);
    const data = await response.json();
    expect(data).toMatchObject({
      tournament: { status: "upcoming", days: 0 },
      matches: [],
    });
    expect(data.tournament.dayTimings).toBeUndefined();
    expect(getStoredMatchesAsync).not.toHaveBeenCalled();
  });

  it("returns only the stored admin-generated fixtures while the tournament is live", async () => {
    activateScheduledTournamentIfDue.mockResolvedValue({
      status: "live",
      launched: false,
    });
    const matches = [{ id: "published-fixture", status: "scheduled", score: undefined, winner: null }];
    loadPortalContentAsync.mockResolvedValue({ tournament: { status: "live" } });
    getStoredMatchesAsync.mockResolvedValue(matches);
    getClassPoolAsync.mockResolvedValue([]);
    hydrateMatchStoreFromSupabase.mockResolvedValue(undefined);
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
    expect(getAllEnrichedMatches).toHaveBeenCalledWith(true, matches);
  });

  it("reports a scheduled launch that cannot publish because its schedule is invalid", async () => {
    activateScheduledTournamentIfDue.mockResolvedValue({
      status: "upcoming",
      launched: false,
      error: "Generate and validate the tournament schedule before it can launch.",
    });

    const response = await GET();

    expect(response.status).toBe(409);
    await expect(response.json()).resolves.toEqual({
      error: "Generate and validate the tournament schedule before it can launch.",
    });
    expect(loadPortalContentAsync).not.toHaveBeenCalled();
  });
});
