import { describe, expect, it, vi } from "vitest";

vi.mock("pdf-parse", () => ({
  default: vi.fn(async () => ({ text: "" })),
}));
import type { ClassPoolEntry } from "../../types";
import { resolveTeamId, validateSchedule3 } from "../schedule3";

const classPool: ClassPoolEntry[] = [
  { id: "bscs-1a", program: "BSCS", semester: 1, section: "A", name: "BSCS 1A", addedAt: "" },
  { id: "bscs-3b", program: "BSCS", semester: 3, section: "B", name: "BSCS 3B", addedAt: "" },
  { id: "se-7a", program: "SE", semester: 7, section: "A", name: "SE 7A", addedAt: "" },
  { id: "ai-5", program: "AI", semester: 5, section: "", name: "AI 5", addedAt: "" },
  { id: "CET", program: "BSCET", semester: 5, section: "", name: "BSCET 5", addedAt: "" },
];

describe("Schedule 3 PDF team mapping", () => {
  it("maps PDF class labels to tournament team ids", () => {
    expect(resolveTeamId("CS-A 1st", classPool, "male")).toBe("bscs-1a-m");
    expect(resolveTeamId("CS-B 3rd", classPool, "male")).toBe("bscs-3b-m");
    expect(resolveTeamId("SE-A 7th", classPool, "female")).toBe("se-7a-f");
    expect(resolveTeamId("AI 5th", classPool, "male")).toBe("ai-5-m");
    expect(resolveTeamId("CET 5th", classPool, "male")).toBe("CET-m");
  });

  it("rejects cross-sport team overlap and less than 60 minutes rest", () => {
    const tournament = {
      days: 4,
    } as Parameters<typeof validateSchedule3>[1];
    const fixed = {
      id: "custom-football-male-m1",
      sportId: "football",
      gender: "male" as const,
      round: 0,
      rounds: 1,
      roundName: "Group match",
      index: 0,
      feeders: [{ team: "bscs-1a-m" }, { team: "bscs-3b-m" }] as [never, never],
      home: "bscs-1a-m",
      away: "bscs-3b-m",
      venueId: "football-1",
      day: 1,
      start: 660,
      end: 685,
      status: "scheduled" as const,
      winner: null,
    };
    const cricket = {
      ...fixed,
      id: "s2-cricket-m-q-r1-m01",
      sportId: "cricket",
      venueId: "cricket-1",
      start: 700,
      end: 740,
      away: "ai-5-m",
      feeders: [{ team: "bscs-1a-m" }, { team: "ai-5-m" }] as [never, never],
    };

    const errors = validateSchedule3([fixed, cricket], tournament, []);
    expect(errors.some((message) => message.includes("bscs-1a-m"))).toBe(true);
  });
});
