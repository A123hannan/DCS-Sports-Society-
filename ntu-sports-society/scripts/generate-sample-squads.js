import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const teams = JSON.parse(fs.readFileSync(path.join(__dirname, "../src/data/teams.json"), "utf8"));
const sports = JSON.parse(fs.readFileSync(path.join(__dirname, "../src/data/sports.json"), "utf8"));

const squadsDir = path.join(__dirname, "../src/data/squads");
fs.mkdirSync(squadsDir, { recursive: true });

const positionsMap = {
  cricket: ["Batsman", "Bowler", "All-rounder", "Wicket-keeper"],
  football: ["Goalkeeper", "Defender", "Midfielder", "Forward", "Substitute"],
  basketball: ["Point Guard", "Shooting Guard", "Small Forward", "Power Forward", "Center"],
  badminton: ["Singles", "Doubles", "Reserve"],
  tugofwar: ["Anchor", "Puller", "Puller", "Reserve"],
  tabletennis: ["Singles", "Doubles", "Reserve"],
};

const allSquads = [];

for (const sport of sports) {
  const sportDir = path.join(squadsDir, sport.id);
  fs.mkdirSync(sportDir, { recursive: true });

  const posList = positionsMap[sport.id] || ["Player"];

  for (const team of teams) {
    const playerCount = sport.id === "cricket" ? 11 : sport.id === "football" ? 8 : 6;
    const players = [];
    for (let i = 1; i <= playerCount; i++) {
      players.push({
        name: `[Player name ${i}]`,
        rollNo: `[Roll no. ${i}]`,
        position: posList[(i - 1) % posList.length],
      });
    }

    const squad = {
      teamId: team.id,
      sportId: sport.id,
      captain: "[Player name]",
      viceCaptain: "[Player name]",
      manager: "[Player name]",
      players,
      _sample: true,
    };

    allSquads.push(squad);
    fs.writeFileSync(path.join(sportDir, `${team.id}.json`), JSON.stringify(squad, null, 2));
  }
}

fs.writeFileSync(path.join(__dirname, "../src/data/squads.json"), JSON.stringify(allSquads, null, 2));
console.log(`Generated sample squads for ${allSquads.length} combinations.`);
