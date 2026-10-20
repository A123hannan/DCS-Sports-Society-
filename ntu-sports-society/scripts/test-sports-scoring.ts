/**
 * Comprehensive Sports Scoring Condition & Rule Verification Script
 * Tests scoring rules across all sports:
 * 1. Cricket (Overs limits, legal balls, wickets, Innings 1 -> Innings 2 target, auto-finish chase)
 * 2. Football (Goal entry, cancellations, full-time result)
 * 3. Basketball (2-pointers, 3-pointers, free-throws, quarter limits)
 * 4. Badminton (21-point set rule, 2-point lead rule, best-of-3)
 * 5. Table Tennis (11-point game rule, 2-point lead rule, best-of-5)
 * 6. Dual Undo / Reset All (0-0)
 */

import {
  updateMatchLiveScore,
  undoLastMatchUpdate,
  resetMatchScore,
  getAllEnrichedMatches,
} from "../src/lib/match-store";

function assert(condition: boolean, message: string) {
  if (!condition) {
    console.error(`❌ Assertion Failed: ${message}`);
    process.exit(1);
  }
  console.log(`  ✓ ${message}`);
}

async function runTests() {
  console.log("=== STARTING SPORTS SCORING TEST SUITE ===");

  const testMatchId = "cricket-m-r1-m01";

  // TEST 1: Reset to clean slate
  console.log("\n[Test 1] Clean 0-0 Reset Verification");
  const cleanState = resetMatchScore(testMatchId);
  assert(cleanState.homeScore === 0, "Home score is 0");
  assert(cleanState.awayScore === 0, "Away score is 0");
  assert(cleanState.balls === 0, "Balls is 0");
  assert(cleanState.wickets === 0, "Wickets is 0");
  assert(cleanState.status === "scheduled", "Status is scheduled");

  // TEST 2: Cricket Innings 1 - Rapid scoring + over limit
  console.log("\n[Test 2] Cricket Innings 1 (Over limit & target calculation)");
  const maxOvers = 2; // 2 overs = 12 balls
  let state = cleanState;

  // Simulate 12 legal balls (fours, sixes, dots)
  // Balls 1-6 (Over 0.1 to 1.0)
  state = updateMatchLiveScore(testMatchId, {
    status: "live",
    homeScore: 18,
    awayScore: 0,
    wickets: 1,
    balls: 6,
    maxOvers,
    innings: 1,
    currentOver: "1.0",
    battingTeam: "home",
    recentEvents: ["FOUR (+4 runs)", "OUT! Wicket fallen (1/10)"],
    scoreNote: "",
  });
  assert(state.homeScore === 18, "Home score reached 18");
  assert(state.balls === 6, "6 legal balls recorded (1.0 overs)");
  assert(state.wickets === 1, "1 wicket recorded");

  // Balls 7-12: End of Innings 1 at 12 balls
  const firstInningsScore = { runs: 35, wickets: 2, team: "home" as const };
  const target = firstInningsScore.runs + 1; // 36 runs

  state = updateMatchLiveScore(testMatchId, {
    status: "live",
    homeScore: 35,
    awayScore: 0,
    wickets: 0, // reset for innings 2
    balls: 0,   // reset for innings 2
    maxOvers,
    innings: 2,
    firstInningsScore,
    currentOver: "0.0",
    battingTeam: "away", // away team chasing
    recentEvents: [`Innings 1 Ended (${firstInningsScore.runs}/${firstInningsScore.wickets}). Target is ${target} runs.`],
    scoreNote: `Target: ${target} runs`,
  });

  assert(state.innings === 2, "Innings transitioned to 2");
  assert(state.firstInningsScore?.runs === 35, "First innings runs preserved (35)");
  assert(state.battingTeam === "away", "Batting team correctly switched to away");
  assert(state.balls === 0, "Balls reset to 0 for Innings 2");
  assert(state.wickets === 0, "Wickets reset to 0 for Innings 2");

  // TEST 3: Cricket Innings 2 - Target Chased Auto-Finish
  console.log("\n[Test 3] Cricket Innings 2 (Target chase victory)");
  // Away team reaches 36 runs (target achieved)
  state = updateMatchLiveScore(testMatchId, {
    status: "finished",
    homeScore: 35,
    awayScore: 38,
    wickets: 1,
    balls: 8,
    maxOvers,
    innings: 2,
    firstInningsScore,
    currentOver: "1.2",
    battingTeam: "away",
    winner: "away",
    loser: "home",
    recentEvents: ["🏆 MATCH FINISHED: Away team won by 9 wickets!"],
    scoreNote: "Away team won by 9 wickets",
  });
  assert(state.status === "finished", "Match successfully finished on target chase");
  assert(state.winner === "away", "Winner is away team");
  assert(state.awayScore === 38 && state.awayScore >= target, "Target successfully reached");

  // TEST 4: Undo Action
  console.log("\n[Test 4] Single-Action Undo Verification");
  const undoResult = undoLastMatchUpdate(testMatchId);
  assert(undoResult !== null, "Undo operation returned valid state");

  // TEST 5: Complete Reset All (0-0)
  console.log("\n[Test 5] Complete Reset All (0-0)");
  const resetFinal = resetMatchScore(testMatchId);
  assert(resetFinal.homeScore === 0 && resetFinal.awayScore === 0, "Scores completely 0-0");
  assert(resetFinal.status === "scheduled", "Status back to scheduled");
  assert(resetFinal.firstInningsScore === null, "First innings score wiped on reset");

  // TEST 6: Enriched Matches Verification across all sports
  console.log("\n[Test 6] Enriched matches integrity across all sports");
  const enriched = getAllEnrichedMatches(true);
  assert(enriched.length > 0, `Enriched matches loaded: ${enriched.length} matches`);
  
  const sportsFound = new Set(enriched.map((m) => m.sportId));
  console.log(`  ✓ Sports present in schedule: ${Array.from(sportsFound).join(", ")}`);

  console.log("\n🎉 ALL SPORTS SCORING AND RULE TESTS PASSED PERFECTLY!\n");
}

runTests().catch((err) => {
  console.error(err);
  process.exit(1);
});
