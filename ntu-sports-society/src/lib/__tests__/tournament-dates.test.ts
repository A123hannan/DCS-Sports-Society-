import { describe, expect, it } from "vitest";
import {
  formatTournamentEventDate,
  getTournamentEventDates,
  getTournamentEventDatesInRange,
} from "../tournament-dates";

describe("tournament event dates", () => {
  it("skips Saturday and Sunday when assigning dates to tournament days", () => {
    expect(getTournamentEventDates("2026-10-23", 3)).toEqual([
      "2026-10-23",
      "2026-10-26",
      "2026-10-27",
    ]);
  });

  it("moves a weekend start date to the next weekday", () => {
    expect(getTournamentEventDates("2026-10-24", 2)).toEqual([
      "2026-10-26",
      "2026-10-27",
    ]);
  });

  it("counts only weekdays inclusively between the selected dates", () => {
    expect(getTournamentEventDatesInRange("2026-10-23", "2026-10-26")).toEqual([
      "2026-10-23",
      "2026-10-26",
    ]);
    expect(getTournamentEventDatesInRange("2026-10-24", "2026-10-25")).toEqual([]);
    expect(getTournamentEventDatesInRange("2026-10-27", "2026-10-26")).toEqual([]);
  });

  it("formats event dates with a weekday label", () => {
    expect(formatTournamentEventDate("2026-10-26")).toBe("Mon, Oct 26");
  });

  it("returns no dates for invalid inputs", () => {
    expect(getTournamentEventDates("2026-02-30", 2)).toEqual([]);
    expect(getTournamentEventDates("2026-10-20", 0)).toEqual([]);
  });
});
