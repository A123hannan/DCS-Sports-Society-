import { readFileSync, existsSync } from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { validateSchedule } from "../src/lib/scheduler/validate";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const schedulePath = existsSync(path.join(__dirname, "../src/data/schedule.generated.json"))
  ? path.join(__dirname, "../src/data/schedule.generated.json")
  : path.join(__dirname, "../reference/data/schedule.generated.json");

if (!existsSync(schedulePath)) {
  console.error(`Error: Schedule file not found at ${schedulePath}`);
  process.exit(1);
}

const raw = JSON.parse(readFileSync(schedulePath, "utf-8"));
const violations = validateSchedule(raw.matches, raw.sports, raw.config);

if (violations.length > 0) {
  console.error(`[SCHEDULE VALIDATION FAILED] ${violations.length} violations found:`);
  for (const v of violations) {
    console.error(`  - [${v.rule}] ${v.message} (matches: ${v.ids.join(", ")})`);
  }
  process.exit(1);
} else {
  console.log(`[SCHEDULE VALIDATION PASSED] 0 rule violations across ${raw.matches.length} matches.`);
  process.exit(0);
}
