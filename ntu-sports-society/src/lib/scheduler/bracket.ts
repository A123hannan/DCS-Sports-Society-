import type { Feed, Gender, Match, Sport } from "../types";

export function rng(seed: number): () => number {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function shuffle<T>(a: T[], r: () => number): T[] {
  const x = [...a];
  for (let i = x.length - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    [x[i], x[j]] = [x[j], x[i]];
  }
  return x;
}

const ROUND_NAMES = [
  "Round of 64",
  "Round of 32",
  "Round of 16",
  "Quarter-final",
  "Semi-final",
  "Final",
];

export function getRoundName(round: number, rounds: number): string {
  const offset = ROUND_NAMES.length - rounds + round;
  return ROUND_NAMES[offset] ?? `Round ${round + 1}`;
}

/**
 * Single-elimination bracket with byes for any team count >= 2.
 * Slots are initially unplaced (venueId "", day 0, start 0, end 0).
 */
export function buildBracket(
  sport: Sport,
  gender: Gender,
  teamIds: string[],
  r: () => number = rng(2026)
): Match[] {
  if (teamIds.length < 2) {
    throw new Error(`Cannot build bracket with fewer than 2 teams: got ${teamIds.length}`);
  }

  const order = shuffle(teamIds, r);
  let size = 1;
  while (size < order.length) size *= 2;
  const rounds = Math.round(Math.log2(size));

  // Byes distribute to bottom / alternating seeds
  const empty = new Set<number>();
  for (let k = 0; k < size - order.length; k++) {
    empty.add(size - 1 - 2 * k);
  }

  const slots: (string | null)[] = [];
  let t = 0;
  for (let s = 0; s < size; s++) {
    slots.push(empty.has(s) ? null : order[t++]);
  }

  const g = gender === "male" ? "m" : "f";
  const out: Match[] = [];

  const mk = (round: number, index: number, a: Feed, b: Feed): Match => ({
    id: `${sport.id}-${g}-r${round + 1}-m${String(index + 1).padStart(2, "0")}`,
    sportId: sport.id,
    gender,
    round,
    rounds,
    roundName: getRoundName(round, rounds),
    index,
    feeders: [a, b],
    home: round === 0 && "team" in a ? a.team : null,
    away: round === 0 && "team" in b ? b.team : null,
    venueId: "",
    day: 0,
    start: 0,
    end: 0,
    status: "scheduled",
    winner: null,
    provisional: round > 0,
  });

  let feeds: Feed[] = [];
  for (let p = 0; p < size / 2; p++) {
    const a = slots[2 * p];
    const b = slots[2 * p + 1];
    if (a && b) {
      const m = mk(0, p, { team: a }, { team: b });
      out.push(m);
      feeds.push({ match: m.id });
    } else {
      feeds.push({ team: (a ?? b)! });
    }
  }

  for (let rd = 1; rd < rounds; rd++) {
    const next: Feed[] = [];
    for (let i = 0; i < feeds.length / 2; i++) {
      const m = mk(rd, i, feeds[2 * i], feeds[2 * i + 1]);
      out.push(m);
      next.push({ match: m.id });
    }
    feeds = next;
  }

  return out;
}
