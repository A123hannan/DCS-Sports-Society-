import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const raw = JSON.parse(fs.readFileSync(path.join(__dirname, "../src/data/schedule.generated.json"), "utf8"));

fs.writeFileSync(path.join(__dirname, "../src/data/classes.json"), JSON.stringify(raw.classes, null, 2));
fs.writeFileSync(path.join(__dirname, "../src/data/teams.json"), JSON.stringify(raw.teams, null, 2));
fs.writeFileSync(path.join(__dirname, "../src/data/sports.json"), JSON.stringify(raw.sports, null, 2));
fs.writeFileSync(path.join(__dirname, "../src/data/settings.json"), JSON.stringify(raw.config, null, 2));

const venues = [];
const seen = new Set();
for (const s of raw.sports) {
  for (const g of ["male", "female"]) {
    for (const v of s.venues[g]) {
      if (!seen.has(v.id)) {
        seen.add(v.id);
        venues.push(v);
      }
    }
  }
}
fs.writeFileSync(path.join(__dirname, "../src/data/venues.json"), JSON.stringify(venues, null, 2));

console.log("Core data files extracted successfully.");
