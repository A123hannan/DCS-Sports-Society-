import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

const mocks = vi.hoisted(() => ({
  findClassRepByEmail: vi.fn(),
  addOrUpdateSquad: vi.fn((squad: unknown) => squad),
  getActiveTournament: vi.fn(),
  getClassPool: vi.fn(),
  isScheduleGenerated: vi.fn(),
  getSports: vi.fn(),
}));

vi.mock("@/lib/class-reps-store", () => ({ findClassRepByEmail: mocks.findClassRepByEmail }));
vi.mock("@/lib/squad-store", () => ({
  getAllSquads: vi.fn(() => []),
  addOrUpdateSquad: mocks.addOrUpdateSquad,
}));
vi.mock("@/lib/tournament-store", () => ({ getActiveTournament: mocks.getActiveTournament }));
vi.mock("@/lib/class-pool-store", () => ({ getClassPool: mocks.getClassPool }));
vi.mock("@/lib/schedule-store", () => ({ isScheduleGenerated: mocks.isScheduleGenerated }));
vi.mock("@/lib/data", () => ({ getSports: mocks.getSports }));

import { GET, POST } from "./route";

function request(body: unknown) {
  const cookie = Buffer.from(JSON.stringify({
    role: "class_rep",
    email: "rep@example.com",
    name: "Class Rep",
  })).toString("base64");
  return new NextRequest("http://localhost/api/rep/squads", {
    method: "POST",
    headers: { "Content-Type": "application/json", cookie: `ntu_session=${cookie}` },
    body: JSON.stringify(body),
  });
}

describe("class representative squad contacts", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.findClassRepByEmail.mockReturnValue({
      id: "rep-1",
      name: "Class Rep",
      email: "rep@example.com",
      password: "secret",
      classId: "bscs-3a",
      sportIds: ["cricket"],
      createdAt: "2026-01-01T00:00:00.000Z",
    });
    mocks.getActiveTournament.mockReturnValue(null);
    mocks.getClassPool.mockReturnValue([]);
    mocks.isScheduleGenerated.mockReturnValue(false);
    mocks.getSports.mockReturnValue([{ id: "cricket" }, { id: "football" }]);
  });

  it("persists the captain and vice-captain phone numbers", async () => {
    const response = await POST(request({
      teamId: "bscs-3a-m",
      sportId: "cricket",
      captain: "Captain",
      captainPhone: "+92 300 1234567",
      viceCaptain: "Vice Captain",
      viceCaptainPhone: "+92 300 7654321",
      players: [{ name: "Player", rollNo: "BCS-1" }],
    }));
    const result = await response.json();

    expect(response.status).toBe(200);
    expect(result.squad).toMatchObject({
      captainPhone: "+92 300 1234567",
      viceCaptainPhone: "+92 300 7654321",
    });
    expect(mocks.addOrUpdateSquad).toHaveBeenCalledWith(expect.objectContaining({
      captainPhone: "+92 300 1234567",
      viceCaptainPhone: "+92 300 7654321",
    }));
  });

  it("rejects sports not assigned to the representative", async () => {
    const response = await POST(request({
      teamId: "bscs-3a-m",
      sportId: "football",
      captain: "Captain",
      captainPhone: "+92 300 1234567",
      players: [],
    }));

    expect(response.status).toBe(403);
    expect(mocks.addOrUpdateSquad).not.toHaveBeenCalled();
  });

  it("requires the vice-captain phone when a vice-captain is named", async () => {
    const response = await POST(request({
      teamId: "bscs-3a-m",
      sportId: "cricket",
      captain: "Captain",
      captainPhone: "+92 300 1234567",
      viceCaptain: "Vice Captain",
      players: [],
    }));

    expect(response.status).toBe(400);
    expect(mocks.addOrUpdateSquad).not.toHaveBeenCalled();
  });

  it("allows editing squads after schedule generation and while tournament is live", async () => {
    mocks.getActiveTournament.mockReturnValue({ id: "t-1", status: "live" });
    mocks.isScheduleGenerated.mockReturnValue(true);

    const getRes = await GET(new NextRequest("http://localhost/api/rep/squads", {
      headers: {
        cookie: `ntu_session=${Buffer.from(JSON.stringify({ role: "class_rep", email: "rep@example.com", name: "Class Rep" })).toString("base64")}`,
      },
    }));
    const getData = await getRes.json();
    expect(getRes.status).toBe(200);
    expect(getData.isLocked).toBe(false);

    const postRes = await POST(request({
      teamId: "bscs-3a-m",
      sportId: "cricket",
      captain: "Captain",
      captainPhone: "+92 300 1234567",
      players: [{ name: "New Player", rollNo: "BCS-2" }],
    }));
    expect(postRes.status).toBe(200);
    expect(mocks.addOrUpdateSquad).toHaveBeenCalledOnce();
  });

  it("locks squad editing only after the tournament is completed", async () => {
    mocks.getActiveTournament.mockReturnValue({ id: "t-1", status: "completed" });
    mocks.isScheduleGenerated.mockReturnValue(true);

    const postRes = await POST(request({
      teamId: "bscs-3a-m",
      sportId: "cricket",
      captain: "Captain",
      captainPhone: "+92 300 1234567",
      players: [{ name: "Player", rollNo: "BCS-1" }],
    }));
    expect(postRes.status).toBe(403);
    expect(mocks.addOrUpdateSquad).not.toHaveBeenCalled();
  });
});
