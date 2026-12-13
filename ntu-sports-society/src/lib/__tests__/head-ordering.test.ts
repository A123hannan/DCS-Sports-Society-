import { describe, expect, it } from "vitest";
import { getHeadCategory, sortHeadsByCategory } from "@/lib/head-ordering";

describe("sports head ordering", () => {
  it("keeps each sport's head immediately before its co-heads", () => {
    const heads = [
      { id: "cricket-co", sportId: "cricket", designation: "Boys Cricket Co-Head" },
      { id: "badminton-head", sportId: "badminton", designation: "Boys Badminton Head" },
      { id: "cricket-head", sportId: "cricket", designation: "Boys Cricket Head" },
      { id: "badminton-co", sportId: "badminton", designation: "Boys Badminton Co-Head" },
      { id: "girls-head", sportId: "badminton", designation: "Girls Badminton Head" },
    ];

    expect(sortHeadsByCategory(heads).map((head) => head.id)).toEqual([
      "badminton-head",
      "badminton-co",
      "cricket-head",
      "cricket-co",
      "girls-head",
    ]);
  });

  it("places sports heads without a gender label in the boys category", () => {
    expect(getHeadCategory({
      sportId: "basketball",
      designation: "Basketball & Table Tennis Head",
    })).toBe("boys");
    expect(getHeadCategory({
      sportId: "basketball",
      designation: "Basketball Co-Head",
    })).toBe("boys");
  });
});
