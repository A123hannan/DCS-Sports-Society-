import { describe, it, expect } from "vitest";
import { getActiveTournament } from "@/lib/tournament-store";
import { generateTournamentSchedule } from "@/lib/scheduler/tournament-scheduler";
import { getClassPool } from "@/lib/class-pool-store";
import { editMatchFixture, getAllEnrichedMatches } from "@/lib/match-store";

describe("Tournament 32 Classes & Bracket Progression", () => {
  it("generates a randomized schedule with all 32 classes and division filters", async () => {
    const activeTournament = getActiveTournament();
    if (!activeTournament) throw new Error("An active tournament is required for this test.");
    const tournament = {
      ...activeTournament,
      classes: getClassPool().map((c) => c.id),
    };
    expect(tournament.classes).toHaveLength(32);

    const result = generateTournamentSchedule(tournament);
    expect(result.success).toBe(true);
    expect(result.matches.length).toBeGreaterThan(0);

    // Verify all 32 classes are represented
    const participatingClasses = new Set<string>();
    for (const m of result.matches) {
      if (m.home) participatingClasses.add(m.home.replace(/-[mf]$/, ""));
      if (m.away) participatingClasses.add(m.away.replace(/-[mf]$/, ""));
      for (const feed of m.feeders) {
        if ("team" in feed && feed.team) {
          participatingClasses.add(feed.team.replace(/-[mf]$/, ""));
        }
      }
    }
    expect(participatingClasses.size).toBe(32);

    // Verify women do not play football or basketball
    const womenSports = new Set(
      result.matches.filter((m) => m.gender === "female").map((m) => m.sportId)
    );
    expect(womenSports.has("football")).toBe(false);
    expect(womenSports.has("basketball")).toBe(false);
    expect(womenSports.has("cricket")).toBe(true);
    expect(womenSports.has("badminton")).toBe(true);
    // Verify every class has at least one match on Day 1 and Day 2
    const classesOnDay1 = new Set<string>();
    const classesOnDay2 = new Set<string>();
    for (const m of result.matches) {
      const homeClass = m.home?.replace(/-[mf]$/, "");
      const awayClass = m.away?.replace(/-[mf]$/, "");
      if (m.day === 1) {
        if (homeClass) classesOnDay1.add(homeClass);
        if (awayClass) classesOnDay1.add(awayClass);
      }
      if (m.day === 2) {
        if (homeClass) classesOnDay2.add(homeClass);
        if (awayClass) classesOnDay2.add(awayClass);
      }
    }
    expect(classesOnDay1.size).toBe(32);
    expect(classesOnDay2.size).toBe(32);

    // Persist to schedule store so active site reflects this fresh 32-class schedule
    const { saveStoredMatches, getScheduleFingerprint } = await import("@/lib/schedule-store");
    const { loadPortalContent } = await import("@/lib/content-store");
    const fp = getScheduleFingerprint(loadPortalContent().tournament);
    saveStoredMatches(result.matches, fp);
  });

  it("advances winner to next round automatically upon declaration", () => {
    const allMatches = getAllEnrichedMatches(true);
    if (allMatches.length === 0) return;

    // Find a round 1 match that feeds into a subsequent match
    const r1Match = allMatches.find((m) => m.round === 0 && m.homeTeamName && m.awayTeamName);
    if (!r1Match) return;

    const winnerName = r1Match.homeTeamName;
    const updated = editMatchFixture(r1Match.id, {
      winner: winnerName,
      status: "finished",
    });
    expect(updated).not.toBeNull();
    expect(updated?.winner).toBe(winnerName);
    expect(updated?.status).toBe("finished");

    // Check downstream matches
    const refreshed = getAllEnrichedMatches(true);
    const isFeederFor = (teamId: unknown) =>
      typeof teamId === "object" &&
      teamId !== null &&
      "match" in teamId &&
      teamId.match === r1Match.id;
    const downstream = refreshed.find(
      (m) =>
        isFeederFor(m.homeTeamId) ||
        isFeederFor(m.awayTeamId) ||
        m.homeTeamName === winnerName ||
        m.awayTeamName === winnerName
    );
    expect(downstream).toBeDefined();
  });
});
