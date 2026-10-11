// Reference configuration for the NTU CS Sports Society tournament.
// All numbers below are inputs: change them here (or in src/data/*.json in the real app).
export type Gender = "male" | "female";
export interface SchoolClass { id: string; program: string; semester: number; section: string; name: string }
export interface Venue { id: string; name: string }
export interface Sport {
  id: string; name: string; minutes: number; buffer: number;
  venues: Record<Gender, Venue[]>;
  /** Earliest day each round may be played: [R1, R2, QF, SF, Final] (aligned to the last round). */
  startDay: [number, number, number, number, number];
}

export const CONFIG = {
  dayStart: 10 * 60,        // 10:00
  dayEnd: 16 * 60 + 20,     // 16:20
  days: 5,                  // planned tournament length
  maxDay: 7,                // search limit when repairing (anything after `days` is an overflow)
  minRest: 60,              // winner rest: minutes between two rounds of the SAME sport
  crossRest: Number(process.env.CROSS_REST ?? 60), // rest between two matches of the same team in DIFFERENT sports
  step: 5,                  // slot granularity in minutes
  seed: 2026,
  blackouts: [] as { day?: number; start: number; end: number; label: string }[], // e.g. prayer break
};

// program, semester, sections ("" = single section)
const SPEC: [string, number, string[]][] = [
  ["BSCS", 1, ["A", "B", "C", "D", "E"]], ["SE", 1, ["A", "B"]], ["AI", 1, ["A", "B"]], ["CET", 1, ["A"]],
  ["BSCS", 3, ["A", "B", "C"]], ["SE", 3, ["A", "B", "C"]], ["AI", 3, ["A", "B", "C"]], ["CET", 3, ["A", "B"]],
  ["BSCS", 5, ["A", "B"]], ["SE", 5, ["A", "B"]], ["AI", 5, [""]],
  ["BSCS", 7, ["A", "B"]], ["SE", 7, ["A", "B"]], ["AI", 7, [""]],
];
export const CLASSES: SchoolClass[] = SPEC.flatMap(([program, semester, sections]) =>
  sections.map((section) => ({
    id: `${program}-${semester}${section}`.toLowerCase(), program, semester, section,
    name: `${program} ${semester}${section}`,
  })),
);

const v = (id: string, name: string): Venue => ({ id, name });
const shared = (...vs: Venue[]) => ({ male: vs, female: vs });
export const SPORTS: Sport[] = [
  { id: "cricket", name: "Cricket", minutes: 40, buffer: 5, startDay: [1, 3, 4, 4, 5],
    venues: { male: [v("cricket-a", "Cricket Ground A")], female: [v("cricket-b", "Cricket Ground B")] } },
  { id: "football", name: "Football", minutes: 30, buffer: 5, startDay: [1, 2, 3, 4, 5],
    venues: { male: [v("football-1", "Football Pitch 1")], female: [v("football-2", "Football Pitch 2")] } },
  { id: "basketball", name: "Basketball", minutes: 25, buffer: 5, startDay: [2, 3, 4, 4, 5],
    venues: { male: [v("basketball-1", "Basketball Court 1")], female: [v("basketball-2", "Basketball Court 2")] } },
  { id: "badminton", name: "Badminton", minutes: 20, buffer: 5, startDay: [1, 2, 3, 4, 5],
    venues: shared(v("badminton-1", "Badminton Court 1"), v("badminton-2", "Badminton Court 2")) },
  { id: "tugofwar", name: "Tug of War", minutes: 10, buffer: 5, startDay: [2, 3, 3, 4, 4],
    venues: shared(v("tugofwar-1", "Tug of War Arena")) },
  { id: "tabletennis", name: "Table Tennis", minutes: 10, buffer: 5, startDay: [1, 2, 3, 3, 4],
    venues: shared(v("tt-1", "Table 1"), v("tt-2", "Table 2")) },
];
export const GENDERS: Gender[] = ["male", "female"];
