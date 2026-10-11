// Usage: npx tsx run.ts        -> writes ../data/schedule.generated.json, simulation-report.json, rest-policy-scenarios.json
import { writeFileSync } from "fs";
import { CLASSES, CONFIG, GENDERS, SPORTS } from "./config";
import { Schedule, buildBracket, hhmm, rng, simulateLive } from "./engine";

const OUT = new URL("../data/", import.meta.url).pathname;
const teams = CLASSES.flatMap((c) => GENDERS.map((g) => ({ id: `${c.id}-${g === "male" ? "m" : "f"}`, classId: c.id, gender: g, name: c.name })));

function plan(crossRest: number) {
  CONFIG.crossRest = crossRest;
  const r = rng(CONFIG.seed);
  const all = SPORTS.flatMap((s) => GENDERS.flatMap((g) => buildBracket(s, g, teams.filter((t) => t.gender === g).map((t) => t.id), r)));
  const sched = new Schedule(SPORTS, all);
  sched.placeAll(SPORTS.map((s) => s.id));
  return sched;
}

function evaluate(crossRest: number, N = 300) {
  const sched = plan(crossRest), planViolations = sched.validate().length;
  const lastDay: Record<number, number> = {}, devs: number[] = [];
  let late = 0, unresolved = 0, viol = 0, same = 0, total = 0, sample: ReturnType<typeof simulateLive> | null = null;
  for (let i = 1; i <= N; i++) {
    const x = simulateLive(sched, 1000 + i); if (i === 1) sample = x;
    late += x.late; unresolved += x.unresolved; viol += x.violations.length; lastDay[x.lastDay] = (lastDay[x.lastDay] ?? 0) + 1;
    for (const q of x.resolutions) { devs.push(q.deltaMinutes); total++; if (q.day === q.plannedDay) same++; }
  }
  devs.sort((a, b) => a - b); const q = (p: number) => devs[Math.floor(p * (devs.length - 1))];
  return { sched, sample: sample!, report: {
    crossRestMinutes: crossRest, simulations: N, planRuleViolations: planViolations, ruleViolationsAfterReplay: viol, unresolved,
    finishedByDay5Pct: +(100 * (lastDay[5] ?? 0) / N).toFixed(1), lastDayDistribution: lastDay, avgMatchesPastDay5: +(late / N).toFixed(1),
    laterRoundsOnPlannedDayPct: +(100 * same / total).toFixed(1), medianShiftMinutes: q(0.5), p90ShiftMinutes: q(0.9) } };
}

const scenarios = [60, 45, 30, 15, 0].map((x) => evaluate(x).report);
console.table(scenarios.map(({ lastDayDistribution, ...rest }) => rest));

const main = evaluate(60);
const { sched, sample, report } = main;
console.log("matches per day (plan):", [1, 2, 3, 4, 5].map((d) => sched.matches.filter((m) => m.day === d).length).join(", "));
console.log("last end per day:", [1, 2, 3, 4, 5].map((d) => hhmm(Math.max(...sched.matches.filter((m) => m.day === d).map((m) => m.end)))).join(" "));

const matches = sched.matches.map((m) => ({ ...m, provisional: m.round > 0 }));
writeFileSync(OUT + "schedule.generated.json", JSON.stringify({ config: { ...CONFIG, crossRest: 60 }, classes: CLASSES, teams, sports: SPORTS, matches }));
writeFileSync(OUT + "simulation-report.json", JSON.stringify({ ...report, sampleResolutions: sample.resolutions.filter((x) => x.deltaMinutes > 0).slice(0, 40) }, null, 1));
writeFileSync(OUT + "rest-policy-scenarios.json", JSON.stringify(scenarios, null, 1));
writeFileSync(OUT + "simulation-sample.json", JSON.stringify(sample.schedule.matches.map((m) => ({ id: m.id, sportId: m.sportId, gender: m.gender, round: m.round, roundName: m.roundName, index: m.index, home: m.home, away: m.away, winner: m.winner, day: m.day, start: m.start, end: m.end, venueId: m.venueId, planned: m.planned }))));
