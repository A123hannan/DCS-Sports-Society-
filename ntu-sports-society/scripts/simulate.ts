import { readFileSync, existsSync } from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { Schedule } from "../src/lib/scheduler/plan";
import { simulateLive } from "../src/lib/scheduler/simulate";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const schedulePath = existsSync(path.join(__dirname, "../src/data/schedule.generated.json"))
  ? path.join(__dirname, "../src/data/schedule.generated.json")
  : path.join(__dirname, "../reference/data/schedule.generated.json");

const raw = JSON.parse(readFileSync(schedulePath, "utf-8"));
const planner = new Schedule(raw.sports, raw.matches, raw.config);

console.log("Running 300 live tournament simulations...");
const N = 300;
let late = 0;
let unresolved = 0;
let viol = 0;
const lastDay: Record<number, number> = {};

for (let i = 1; i <= N; i++) {
  const result = simulateLive(planner, 1000 + i);
  late += result.late;
  unresolved += result.unresolved;
  viol += result.violations.length;
  lastDay[result.lastDay] = (lastDay[result.lastDay] ?? 0) + 1;
}

const finishedByDay5Pct = ((100 * (lastDay[5] ?? 0)) / N).toFixed(1);
console.log(`Simulations: ${N}`);
console.log(`Violations after replay: ${viol}`);
console.log(`Unresolved matches: ${unresolved}`);
console.log(`Finished by Day 5: ${finishedByDay5Pct}%`);
console.log(`Day distribution:`, lastDay);
console.log(`Average matches past Day 5: ${(late / N).toFixed(1)}`);
