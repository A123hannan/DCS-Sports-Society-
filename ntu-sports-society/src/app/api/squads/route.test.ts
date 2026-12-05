import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

const mocks = vi.hoisted(() => ({
  getClassPool: vi.fn(),
  getSquad: vi.fn(),
}));

vi.mock("@/lib/class-pool-store", () => ({ getClassPool: mocks.getClassPool }));
vi.mock("@/lib/squad-store", () => ({ getSquad: mocks.getSquad }));

import { GET } from "./route";

describe("public squad lookup", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.getClassPool.mockReturnValue([{ id: "bscs-7a", name: "BSCS 7A" }]);
  });

  it("returns the current saved roster without exposing contact phone numbers", async () => {
    mocks.getSquad.mockReturnValue({
      teamId: "bscs-7a-m",
      sportId: "cricket",
      captain: "Captain",
      captainPhone: "+92 300 1234567",
      viceCaptain: "Vice Captain",
      viceCaptainPhone: "+92 300 7654321",
      manager: "Manager",
      players: [{ name: "Player", rollNo: "CS-1", position: "Opener" }],
    });

    const response = await GET(
      new NextRequest("http://localhost/api/squads?teamId=bscs-7a-m&sportId=cricket")
    );
    const result = await response.json();

    expect(response.status).toBe(200);
    expect(result).toMatchObject({
      className: "BSCS 7A",
      squad: {
        teamId: "bscs-7a-m",
        sportId: "cricket",
        captain: "Captain",
        viceCaptain: "Vice Captain",
        manager: "Manager",
        players: [{ name: "Player", rollNo: "CS-1", position: "Opener" }],
      },
    });
    expect(result.squad).not.toHaveProperty("captainPhone");
    expect(result.squad).not.toHaveProperty("viceCaptainPhone");
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(mocks.getSquad).toHaveBeenCalledWith("bscs-7a-m", "cricket");
  });

  it("requires a team and sport", async () => {
    const response = await GET(new NextRequest("http://localhost/api/squads"));

    expect(response.status).toBe(400);
    expect(await response.json()).toMatchObject({
      error: "Team and sport are required.",
    });
    expect(mocks.getSquad).not.toHaveBeenCalled();
  });
});
