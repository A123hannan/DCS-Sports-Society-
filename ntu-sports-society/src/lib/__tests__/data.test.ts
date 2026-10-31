import { describe, it, expect } from "vitest";
import {
  getClasses,
  getTeams,
  getSports,
  getVenues,
  getSettings,
  getMatches,
  getSquads,
  validateAllData,
} from "../data";
import { getAnnouncements, getChampions, getCommittee } from "../portal-data";
import { SchoolClassSchema } from "../schemas";

describe("Phase 1 Data Layer", () => {
  it("loads 32 classes exactly matching tournament spec", () => {
    const classes = getClasses();
    expect(classes).toHaveLength(32);
    expect(classes.every((c) => ["BSCS", "SE", "AI", "CET", "BSDA"].includes(c.program))).toBe(true);
  });

  it("loads 64 teams (32 classes x 2 genders)", () => {
    const teams = getTeams();
    expect(teams).toHaveLength(64);
    const maleTeams = teams.filter((t) => t.gender === "male");
    const femaleTeams = teams.filter((t) => t.gender === "female");
    expect(maleTeams).toHaveLength(32);
    expect(femaleTeams).toHaveLength(32);
  });

  it("loads 6 sports with their durations and venues", () => {
    const sports = getSports();
    expect(sports).toHaveLength(6);
    const sportNames = sports.map((s) => s.id);
    expect(sportNames).toContain("cricket");
    expect(sportNames).toContain("football");
    expect(sportNames).toContain("basketball");
    expect(sportNames).toContain("badminton");
    expect(sportNames).toContain("tugofwar");
    expect(sportNames).toContain("tabletennis");

    const cricket = sports.find((s) => s.id === "cricket")!;
    expect(cricket.minutes).toBe(40);
    expect(cricket.buffer).toBe(5);

    const venues = getVenues();
    expect(venues.length).toBeGreaterThan(0);
  });

  it("loads 360 matches from schedule", () => {
    const matches = getMatches();
    expect(matches).toHaveLength(360);
    expect(matches.every((m) => m.id && m.sportId)).toBe(true);
  });

  it("does not expose placeholder squad rosters as registered teams", () => {
    const squads = getSquads();
    expect(squads.every((squad) => !squad._sample)).toBe(true);
    expect(squads.every((squad) => !squad.captain.includes("[Player name"))).toBe(true);
    expect(squads.every((squad) => squad.players.every((player) =>
      !player.name.includes("[Player name") && !player.rollNo.includes("[Roll no.")
    ))).toBe(true);
  });

  it("loads valid settings with 5 tournament days", () => {
    const settings = getSettings();
    expect(settings.days).toBe(5);
    expect(settings.dayStart).toBe(600); // 10:00 AM
    expect(settings.dayEnd).toBe(980);   // 4:20 PM
    expect(settings.restSameSport).toBe(60);
    expect(settings.restCrossSport).toBe(60);
  });

  it("validates optional historical content without fabricating records", () => {
    expect(getChampions().every((record) => typeof record.year === "number")).toBe(true);
    expect(getCommittee().every((member) => Boolean(member.name && member.role))).toBe(true);
    expect(getAnnouncements().every((announcement) => Boolean(announcement.title))).toBe(true);
  });

  it("validates all data successfully", () => {
    const res = validateAllData();
    expect(res.valid).toBe(true);
    expect(res.summary.classes).toBe(32);
    expect(res.summary.teams).toBe(64);
    expect(res.summary.sports).toBe(6);
  });

  it("fails with readable error message when data is invalid", () => {
    const invalidClass = {
      id: "invalid-1",
      program: "", // empty program string is invalid
      semester: 1,
      section: "A",
      name: "Invalid",
    };

    const parsed = SchoolClassSchema.safeParse(invalidClass);
    expect(parsed.success).toBe(false);
    if (!parsed.success) {
      const msg = parsed.error.errors.map((e) => `${e.path.join(".")}: ${e.message}`).join(", ");
      expect(msg).toContain("program");
    }
  });
});
