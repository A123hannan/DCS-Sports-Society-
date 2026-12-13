import { describe, expect, it } from "vitest";
import { TournamentConfigUpdateSchema } from "@/lib/content-store";

describe("custom schedule launch time", () => {
  it("accepts valid local date-times and an empty value to reset to tournament start", () => {
    expect(
      TournamentConfigUpdateSchema.safeParse({
        scheduleLaunchAt: "2026-12-20T15:30",
      }).success,
    ).toBe(true);
    expect(
      TournamentConfigUpdateSchema.safeParse({
        scheduleLaunchAt: "",
      }).success,
    ).toBe(true);
  });

  it("rejects invalid calendar dates and times", () => {
    expect(
      TournamentConfigUpdateSchema.safeParse({
        scheduleLaunchAt: "2026-02-31T15:30",
      }).success,
    ).toBe(false);
    expect(
      TournamentConfigUpdateSchema.safeParse({
        scheduleLaunchAt: "2026-12-20T25:30",
      }).success,
    ).toBe(false);
  });
});
