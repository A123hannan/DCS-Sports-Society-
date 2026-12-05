import { NextRequest } from "next/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  canScoreMatch,
  createScorerSessionProof,
  getScorerIdentity,
} from "@/lib/auth/scorer-authorization";

vi.mock("@/lib/match-store", () => ({
  getAllEnrichedMatches: () => [
    {
      id: "cricket-1",
      sportId: "cricket",
      assignment: { umpireEmail: "umpire@example.com" },
    },
    {
      id: "football-1",
      sportId: "football",
      assignment: { umpireEmail: "other@example.com" },
    },
  ],
}));

afterEach(() => {
  vi.unstubAllEnvs();
});

function requestWithSession(session: Record<string, unknown>) {
  const encoded = Buffer.from(JSON.stringify(session)).toString("base64");
  return new NextRequest("http://localhost/api/scorer/score", {
    headers: { cookie: `ntu_session=${encoded}` },
  });
}

describe("scorer authorization", () => {
  it("accepts a signed scorer session and rejects tampered or expired sessions", () => {
    vi.stubEnv("ADMIN_PASSWORD", "test-signing-secret");
    const issuedAt = Date.now();
    const email = "umpire@example.com";
    const scorerProof = createScorerSessionProof(email, issuedAt);

    expect(getScorerIdentity(requestWithSession({
      role: "scorer",
      email,
      iat: issuedAt,
      scorerProof,
    }))).toEqual({ role: "scorer", email });

    expect(getScorerIdentity(requestWithSession({
      role: "scorer",
      email,
      iat: issuedAt,
      scorerProof: "0".repeat(64),
    }))).toBeNull();

    expect(getScorerIdentity(requestWithSession({
      role: "scorer",
      email,
      iat: issuedAt - 8 * 24 * 60 * 60 * 1000,
      scorerProof: createScorerSessionProof(email, issuedAt - 8 * 24 * 60 * 60 * 1000),
    }))).toBeNull();
  });

  it("lets a sport head officiate their own sport, but not another sport", () => {
    const head = { role: "head" as const, email: "head@example.com", sportId: "cricket" };

    expect(canScoreMatch(head, "cricket-1")).toBe(true);
    expect(canScoreMatch(head, "football-1")).toBe(false);
  });

  it("limits an umpire to fixtures assigned to their email", () => {
    const umpire = { role: "scorer" as const, email: "umpire@example.com" };

    expect(canScoreMatch(umpire, "cricket-1")).toBe(true);
    expect(canScoreMatch(umpire, "football-1")).toBe(false);
  });
});
