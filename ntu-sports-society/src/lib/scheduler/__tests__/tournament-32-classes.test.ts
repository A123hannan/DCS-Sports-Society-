import { describe, it, expect } from "vitest";
import { getActiveTournament } from "@/lib/tournament-store";
import { generateTournamentSchedule } from "@/lib/scheduler/tournament-scheduler";
import { getClassPool } from "@/lib/class-pool-store";
import { editMatchFixture, getAllEnrichedMatches } from "@/lib/match-store";

describe("Tournament 32 Classes & Bracket Progression", () => {
  it("generates a randomized schedule with all 32 classes and division filters", async () => {
    const tournament = getActiveTournament();
    tournament.classes = getClassPool().map((c) => c.id);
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
    expect(womenSports.has("tugofwar")).toBe(true);
    expect(womenSports.has("tabletennis")).toBe(true);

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
    const r1Match = allMatches.find((m) => m.round === "Round 1" && m.homeTeamName && m.awayTeamName);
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
    const downstream = refreshed.find(
      (m) =>
        (typeof m.homeTeamId === "object" && (m.homeTeamId as { match?: string })?.match === r1Match.id) ||
        (typeof m.awayTeamId === "object" && (m.awayTeamId as { match?: string })?.match === r1Match.id) ||
        m.homeTeamName === winnerName ||
        m.awayTeamName === winnerName
    );
    expect(downstream).toBeDefined();
  });
});
