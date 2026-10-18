import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

const mocks = vi.hoisted(() => ({
  getClasses: vi.fn(),
  getSports: vi.fn(),
  findHeadByEmail: vi.fn(),
  verifyHeadSessionProof: vi.fn(),
  getAllSquads: vi.fn(),
  getAllUmpires: vi.fn(),
}));

vi.mock("@/lib/data", () => ({ getClasses: mocks.getClasses, getSports: mocks.getSports }));
vi.mock("@/lib/heads-store", () => ({
  findHeadByEmail: mocks.findHeadByEmail,
  verifyHeadSessionProof: mocks.verifyHeadSessionProof,
}));
vi.mock("@/lib/squad-store", () => ({ getAllSquads: mocks.getAllSquads }));
vi.mock("@/lib/umpires-store", () => ({ getAllUmpires: mocks.getAllUmpires }));

import { GET } from "./route";

function headRequest(session: Record<string, unknown>) {
  const cookie = Buffer.from(JSON.stringify(session)).toString("base64");
  return new NextRequest("http://localhost/api/head/data", {
    headers: { cookie: `ntu_session=${cookie}` },
  });
}

describe("/api/head/data", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.getSports.mockReturnValue([
      { id: "cricket", name: "Cricket" },
      { id: "football", name: "Football" },
    ]);
    mocks.getClasses.mockReturnValue([{ id: "bscs-3a", name: "BSCS 3A" }]);
    mocks.findHeadByEmail.mockReturnValue({
      id: "head-1",
      name: "Cricket Lead",
      sportId: "cricket",
      designation: "Cricket Head",
      image: "/head.jpg",
      email: "head.cricket@dcs.ntu.edu.pk",
      password: "secret",
    });
    mocks.verifyHeadSessionProof.mockReturnValue(true);
    mocks.getAllSquads.mockReturnValue([
      { teamId: "bscs-3a-m", sportId: "cricket", captain: "Captain", captainPhone: "+92 300 1234567", viceCaptain: "Deputy", viceCaptainPhone: "+92 300 7654321", players: [] },
      { teamId: "bscs-3a-f", sportId: "football", captain: "Other sport", players: [] },
    ]);
    mocks.getAllUmpires.mockReturnValue([
      { id: "cricket-official", name: "Cricket Official", email: "cricket@example.com", password: "secret", role: "Umpire", specialtySport: "Cricket" },
      { id: "all-sports-official", name: "All Sports Official", email: "all@example.com", password: "secret", role: "Umpire", specialtySport: "All Sports" },
      { id: "football-official", name: "Football Official", email: "football@example.com", password: "secret", role: "Umpire", specialtySport: "Football" },
    ]);
  });

  it("returns only the assigned sport's squads and officials without secrets", async () => {
    const response = await GET(headRequest({
      role: "head",
      email: "head.cricket@dcs.ntu.edu.pk",
      headId: "head-1",
      iat: Date.now(),
      headProof: "signed-proof",
    }));
    const result = await response.json();

    expect(response.status).toBe(200);
    expect(result.squads).toHaveLength(1);
    expect(result.squads[0]).toMatchObject({
      className: "BSCS 3A",
      captainPhone: "+92 300 1234567",
      viceCaptainPhone: "+92 300 7654321",
    });
    expect(result.umpires.map((umpire: { id: string }) => umpire.id)).toEqual([
      "cricket-official",
      "all-sports-official",
    ]);
    expect(JSON.stringify(result)).not.toContain("secret");
  });

  it("rejects sessions without a valid head proof", async () => {
    const response = await GET(headRequest({
      role: "head",
      email: "head.cricket@dcs.ntu.edu.pk",
      headId: "head-1",
      iat: Date.now(),
    }));

    expect(response.status).toBe(403);
    expect(mocks.getAllSquads).not.toHaveBeenCalled();
  });
});
