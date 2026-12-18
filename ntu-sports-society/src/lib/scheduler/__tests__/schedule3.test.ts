import { describe, expect, it } from "vitest";
import type { ClassPoolEntry } from "../../types";
import { resolveTeamId } from "../schedule3";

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
});
