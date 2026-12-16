import { describe, expect, it } from "vitest";
import {
  adaptSportScheduleForDays,
  formatTournamentEventDate,
  getTournamentEventDates,
  getTournamentEventDatesInRange,
  resizeDayTimingList,
} from "../tournament-dates";
import type { TournamentSport } from "../types";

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

  it("adapts split_days and timings cleanly as tournament days increase or decrease", () => {
    const baseSport: TournamentSport = {
      sportId: "badminton",
      name: "Badminton",
      maleEnabled: true,
      femaleEnabled: true,
      matchDurationMinutes: 20,
      bufferMinutes: 5,
      venues: { male: [{ id: "b1", name: "Court 1" }], female: [{ id: "b1", name: "Court 1" }] },
      dayTimings: Array.from({ length: 7 }, (_, i) => ({
        day: i + 1,
        startMinutes: 860,
        endMinutes: 980,
      })),
      genderScheduleMode: "split_days",
      genderDayAssignments: {
        male: [1, 3, 4, 6, 7],
        female: [2, 5, 7],
      },
      classIds: {
        male: Array.from({ length: 25 }, (_, i) => `m-${i}`),
        female: Array.from({ length: 20 }, (_, i) => `f-${i}`),
      },
    };

    const shrunk5 = adaptSportScheduleForDays(baseSport, 5, 7);
    expect(shrunk5.dayTimings).toHaveLength(5);
    expect(shrunk5.genderDayAssignments?.female).toEqual([2, 4, 5]);
    expect(shrunk5.genderDayAssignments?.male).toEqual([1, 3, 5]);

    const shrunk4 = adaptSportScheduleForDays(baseSport, 4, 7);
    expect(shrunk4.genderDayAssignments?.female).toEqual([2, 3, 4]);
    expect(shrunk4.genderDayAssignments?.male).toEqual([1, 3, 4]);

    const shrunk2 = adaptSportScheduleForDays(baseSport, 2, 7);
    expect(shrunk2.genderDayAssignments?.female).toEqual([1, 2]);
    expect(shrunk2.genderDayAssignments?.male).toEqual([1, 2]);

    const expanded9 = adaptSportScheduleForDays(shrunk5, 9, 5);
    expect(expanded9.dayTimings).toHaveLength(9);
    expect(expanded9.genderDayAssignments?.female?.filter((d) => d < 9).length).toBe(4);
    expect(expanded9.genderDayAssignments?.male?.filter((d) => d < 9).length).toBe(4);

    const singleGender = adaptSportScheduleForDays({ ...baseSport, femaleEnabled: false }, 7, 7);
    expect(singleGender.genderScheduleMode).toBe("time_blocks");

    expect(resizeDayTimingList(baseSport.dayTimings, 3)?.map((t) => t.day)).toEqual([1, 2, 3]);
  });
});
