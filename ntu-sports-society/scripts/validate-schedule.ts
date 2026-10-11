import { readFileSync, existsSync } from "fs";
import path from "path";
import { fileURLToPath } from "url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

interface Match {
  id: string;
  sportId: string;
  gender: string;
  round: number;
  rounds: number;
  home: string | null;
  away: string | null;
  venueId: string;
  day: number;
  start: number;
  end: number;
  feeders: any[];
}

interface Sport {
  id: string;
  buffer: number;
}

const schedulePath = existsSync(path.join(__dirname, "../src/data/schedule.generated.json"))
  ? path.join(__dirname, "../src/data/schedule.generated.json")
  : path.join(__dirname, "../reference/data/schedule.generated.json");

if (!existsSync(schedulePath)) {
  console.error(`Error: Schedule file not found at ${schedulePath}`);
  process.exit(1);
}

const raw = JSON.parse(readFileSync(schedulePath, "utf-8"));
const config = raw.config;
const sportsMap = new Map<string, Sport>(raw.sports.map((s: any) => [s.id, s]));
const matches: Match[] = raw.matches;

const abs = (day: number, min: number) => (day - 1) * 1440 + min;

const violations: Array<{ rule: string; ids: string[]; message: string }> = [];

// H4: Day window
for (const m of matches) {
  if (m.start < config.dayStart || m.end > config.dayEnd || m.day < 1) {
    violations.push({ rule: "H4", ids: [m.id], message: `${m.id} outside day window` });
  }
}

// H3: Venue double-booking
const byVenue = new Map<string, Match[]>();
for (const m of matches) {
  if (m.venueId) {
    const list = byVenue.get(m.venueId) ?? [];
    list.push(m);
    byVenue.set(m.venueId, list);
  }
}

for (const [vid, list] of byVenue) {
  const sorted = [...list].sort((a, b) => abs(a.day, a.start) - abs(b.day, b.start));
  for (let i = 1; i < sorted.length; i++) {
    const p = sorted[i - 1];
    const c = sorted[i];
    const b = Math.max(sportsMap.get(p.sportId)?.buffer ?? 5, sportsMap.get(c.sportId)?.buffer ?? 5);
    if (abs(c.day, c.start) < abs(p.day, p.end) + b) {
      violations.push({ rule: "H3", ids: [p.id, c.id], message: `venue ${vid} double-booked` });
    }
  }
}

// H1 & H2: Team overlaps and rest
const byTeam = new Map<string, Match[]>();
for (const m of matches) {
  for (const t of [m.home, m.away]) {
    if (t) {
      const list = byTeam.get(t) ?? [];
      list.push(m);
      byTeam.set(t, list);
    }
  }
}

for (const [team, list] of byTeam) {
  const sorted = list.filter((m) => m.venueId).sort((a, b) => abs(a.day, a.start) - abs(b.day, b.start));
  for (let i = 1; i < sorted.length; i++) {
    const gap = abs(sorted[i].day, sorted[i].start) - abs(sorted[i - 1].day, sorted[i - 1].end);
    if (gap < 0) {
      violations.push({ rule: "H1", ids: [sorted[i - 1].id, sorted[i].id], message: `${team} in two matches at once` });
    } else {
      const rest = sorted[i].sportId === sorted[i - 1].sportId ? config.minRest : config.crossRest;
      if (gap < rest) {
        violations.push({ rule: "H2", ids: [sorted[i - 1].id, sorted[i].id], message: `${team} rests only ${gap} min (required ${rest})` });
      }
    }
  }
}

// F1: Winner rest from feeders
const byId = new Map(matches.map((m) => [m.id, m]));
for (const m of matches) {
  for (const f of m.feeders) {
    if (f && "match" in f) {
      const fm = byId.get(f.match);
      if (fm && fm.venueId && m.venueId) {
        if (abs(m.day, m.start) < abs(fm.day, fm.end) + config.minRest) {
          violations.push({ rule: "F1", ids: [fm.id, m.id], message: `${m.id} starts before ${fm.id} winner rested` });
        }
      }
    }
  }
}

if (violations.length > 0) {
  console.error(`[SCHEDULE VALIDATION FAILED] ${violations.length} violations found:`);
  for (const v of violations) {
    console.error(`  - [${v.rule}] ${v.message} (matches: ${v.ids.join(", ")})`);
  }
  process.exit(1);
} else {
  console.log(`[SCHEDULE VALIDATION PASSED] 0 rule violations across ${matches.length} matches.`);
  process.exit(0);
}
