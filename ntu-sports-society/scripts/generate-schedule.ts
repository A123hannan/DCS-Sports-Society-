import { writeFileSync } from "fs";
import path from "path";
import { fileURLToPath } from "url";
import classesJson from "../src/data/classes.json";
import sportsJson from "../src/data/sports.json";
import settingsJson from "../src/data/settings.json";
import { buildBracket, rng } from "../src/lib/scheduler/bracket";
import { Schedule } from "../src/lib/scheduler/plan";
import type { Gender, SchoolClass, Sport, Team } from "../src/lib/types";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const OUT_DIR = path.join(__dirname, "../src/data");

const classes = classesJson as SchoolClass[];
const sports = sportsJson as Sport[];
const settings = settingsJson;

const GENDERS: Gender[] = ["male", "female"];

const teams: Team[] = classes.flatMap((c) =>
  GENDERS.map((g) => ({
    id: `${c.id}-${g === "male" ? "m" : "f"}`,
    classId: c.id,
    gender: g,
    name: c.name,
  }))
);

export function generatePlan(crossRest = 60) {
  const config = { ...settings, crossRest };
  const r = rng(config.seed ?? 2026);
  const allMatches = sports.flatMap((s) =>
    GENDERS.flatMap((g) =>
      buildBracket(
        s,
        g,
        teams.filter((t) => t.gender === g).map((t) => t.id),
        r
      )
    )
  );

  const sched = new Schedule(sports, allMatches, config);
  sched.placeAll(sports.map((s) => s.id));
  return { sched, teams, sports, config };
}

if (process.argv[1] && process.argv[1].includes("generate-schedule")) {
  console.log("Generating tournament schedule...");
  const { sched, teams: genTeams, sports: genSports, config } = generatePlan(60);
  const matches = sched.matches.map((m) => ({
    ...m,
    provisional: m.round > 0,
  }));

  const payload = {
    config,
    classes,
    teams: genTeams,
    sports: genSports,
    matches,
  };

  writeFileSync(
    path.join(OUT_DIR, "schedule.generated.json"),
    JSON.stringify(payload, null, 2)
  );
  console.log(`Generated ${matches.length} matches in schedule.generated.json`);
}
