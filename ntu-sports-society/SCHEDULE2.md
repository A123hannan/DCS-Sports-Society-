# Schedule 2 — Adaptive Round-by-Round Tournament Engine

Schedule 2 is built completely from scratch in `src/lib/scheduler/schedule2.ts`, independently of Schedule 1 (`tournament-scheduler.ts`, `plan.ts`, `tournament-placement.ts`, `bracket.ts`). It dynamically reads your tournament dates, number of days, daily hours, sport/gender divisions, campus venues, and class pool, and constructs the highest-match tournament format that cleanly fits all constraints.

---

## 1. End-to-End Pipeline

1. **API Entry Point (`src/app/api/admin/schedule/generate/route.ts`)**
   - When the admin triggers **Schedule 2 — Adaptive Multi-Format** (`strategy === "schedule2"`), the route loads the active tournament config, live class pool (`getClassPoolAsync`), sport configurations, and daily timings, then calls `generateSchedule2(tournament)`.
   - The resulting fixtures and `strategy: "schedule2"` are stored in `schedule-store` (`saveStoredMatchesAsync`), and manual edits in `PUT /api/admin/matches` are validated with `validateSchedule2`.

2. **Input Parsing & Shared-Venue Capacity (`parseSchedule2Input`)**
   - Validates tournament day count (`days >= 2`), consecutive `dayTimings`, unique `classes` (`>= 2`), and unique sports.
   - Identifies each enabled `(sport, gender)` division (`maleEnabled` / `femaleEnabled`) and resolves its participating classes (`sport.classIds?.[gender] ?? tournament.classes`).
   - Intersects **tournament daily hours** × **sport daily hours** × **gender daily hours**, then subtracts any **blackouts** to get playable `dayIntervals` per division per day.
   - Accounts for **shared physical venues** across overlapping divisions (e.g., Badminton sharing `badminton-1` and `badminton-2`, or Table Tennis sharing `tt-1`) by proportionally splitting overlapping slot capacity so shared courts/tables are never over-counted.
   - Reserves Day `days` for Finals and computes `prelimCapacity` and `totalSeqRoundCapacity` across preliminary days `1 .. (days - 1)`.

---

## 2. Dynamic Format Selection (`chooseMaxFunFormats`, `getOrderedFormatLadder`)

Schedule 2 maximizes matches per team by choosing the richest format from each division's ladder that fits its venue capacity, sequential round depth, and global cross-sport team bandwidth:

### Divisions with `9+` Classes
| Format | Guaranteed Matches / Team | Playoffs | Total Matches (for `N` teams) |
|---|---:|---|---:|
| `qual_4_top8` *(N ≥ 10)* | 4 | Top 8 → QF, SF, Final | `2N + 7` |
| `qual_3_top8` *(even N ≥ 10)* | 3 | Top 8 → QF, SF, Final | `1.5N + 7` |
| `qual_2_top8` | 2 | Top 8 → QF, SF, Final | `N + 7` |
| `qual_2_top4` | 2 | Top 4 → SF, Final | `N + 3` |
| `qual_2_top2` | 2 | Top 2 → Final | `N + 1` |
| `single_elimination` | 1 *(fallback)* | Knockout bracket | `N - 1` |

### Divisions with `3–8` Classes
- **`double_round_robin_top4`** (`3–5` teams): every team plays every other team twice, then Top 4 play SF + Final (or Top 2 Final for 3 teams).
- **`round_robin_top4`** (`4–8` teams): full single round-robin (`N - 1` matches/team), then Top 4 SF + Final.
- **`qual_2_top4`** (`6–8` teams): 2 guaranteed qualification matches/team, then Top 4 SF + Final.
- **`double_elimination`** (`3–8` teams): Winners Bracket + Losers Bracket + Grand Final (`2N - 2` matches; requires 2 losses to be eliminated).
- **`round_robin_top2`** / **`qual_2_top2`** / **`single_elimination`**: compact fallbacks if hours or days are tight.

### Two-Class Divisions (`N = 2`)
- **`best_of_5`** (5 matches), **`best_of_3`** (3 matches), or **`single_elimination`** (1 Final).

### Odd Class Counts (`buildQualificationRounds`)
- When `N` is odd (for example `27` classes) and `matchesPerTeam` is `2` or `4`, Schedule 2 decomposes a cycle of `N` teams into disjoint rounds:
  - **Round 1**: `(N - 1) / 2` disjoint matches (covering `N - 1` teams; e.g., 13 matches = 26 of 27 teams).
  - **Round 2 & Round 3**: Remaining pairings split cleanly across 2 disjoint rounds, starting with the resting team so every team plays the exact same number of distinct opponents with zero duplicate matchups in a round.

### Automatic Bottleneck Step-Down
- If a division's format cannot fit all rest/venue/round rules during placement, `generateSchedule2` automatically steps down the failing bottleneck division one notch on its format ladder and retries.

---

## 3. Hard Scheduling Constraints (`canPlaceAt`, `validateSchedule2`)

1. **Strict Round-by-Round Non-Mixing (`ROUND_ORDER`)**
   - Matches are scheduled globally wave-by-wave (`round 0` → `round 1` → … → `Finals`).
   - Within every `(sport, gender)` division, **every match of Round `r - 1` must finish (plus rest) before any match of Round `r` can start**. Round 1 and Round 2 are never interleaved.
2. **Zero Same-Team Overlap (`TEAM_OVERLAP`)**
   - A team (`classId-m` or `classId-f`) never plays two matches at the same time across any sport.
   - Cross-gender matches for the same class (`classId-m` vs `classId-f`) also receive a soft clash penalty so they stay separated whenever slots allow.
3. **~45-Minute Rest Gap (`TEAM_REST`, `FEEDER_ORDER`)**
   - Targets **`>= 45` minutes** of rest between any two matches of the same team (same sport, cross-sport, and feeder-to-dependent).
   - If tight sport hours prevent fitting a match at 45 minutes, it adapts in progressive tiers (`45 → 40 → 35 → 30` min) with heavy penalties for anything below 45 minutes.
4. **Venue Separation & Buffers (`VENUE_OVERLAP`)**
   - No venue hosts overlapping matches, respecting `max(bufferA, bufferB)` changeover minutes between consecutive matches (including shared venues across men and women).
5. **Playable Windows & Finals Day (`DAY_WINDOW`, `SPORT_WINDOW`, `DURATION`, `FINALS_DAY`)**
   - Every match stays strictly inside its day's tournament hours, sport/gender hours, and outside blackouts, with Finals placed on the final day (`days`).

---

## 4. Daily Balance, Early Coverage & Finals Staggering

- **Days 1–3 Round 1 Coverage**: Opening matches (`openingMatchIds`) are strongly prioritized within Days `1 .. min(3, prelimDays)`, and per-division quotas ensure Days 1–3 have capacity to cover Round 0 across all classes whenever physical court/table hours permit.
- **Per-Division & Global Daily Quotas (`divDayTargets`, `globalDayTargets`)**:
  - Computed **separately for each `(sport, gender)` division** using each day's actual capacity, lightly front-loaded across the first 3–4 days (`~1.12x–1.15x`) and tapering smoothly toward Semi-finals day (`~0.72x–0.75x`).
  - Earlier days fill cleanly up to their quota before spilling to the next day, preventing imbalanced spikes (such as 3 matches on Day 1 and 7 on Day 3) or late-day traffic jams.
- **Semi-Finals & Finals Staggering**:
  - Divisions with `>= 4` teams include Semi-finals anchored toward `prelimEndDay`, and Finals on Finals Day are staggered across available time slots to minimize concurrent Finals across sports.

---

## 5. Live Progression & Standings Resolution

- **Feed Types (`src/lib/types.ts`, `src/lib/schemas.ts`)**:
  - `{ team }` for direct participants.
  - `{ match, outcome?: "winner" | "loser" }` for Single/Double Elimination advancement.
  - `{ group, rank }` for Qualification League / Group Stage advancement to Quarter-finals, Semi-finals, and Finals.
- **Live Advancement (`src/lib/match-store.ts`)**:
  - As qualification matches finish (`status === "finished"`), `getAllEnrichedMatches` ranks teams in `groupId` by **Points** (2 per win, 1 per tie) → **Wins** → **Score Differential** → **Total Scored** → deterministic ID tie-break, and automatically populates the Top-K playoff slots.
- **Public Views**:
  - `/results` (`src/app/results/page.tsx`) renders a live **Qualification Standings** table (with `Q` badges for qualifying spots ranked by Points → Wins → Net Margin → Scored), a **Stage Flow** progression strip (`Round 1 → Round 2 → ... → Quarter-final → Semi-final → Final`), and the full round-by-round bracket.
  - `/schedule` (`src/app/schedule/page.tsx`) displays `Qualifier #N`, `Winner of ...`, and `Loser of ...` placeholders until resolved.

---

## 6. Campus Ground Configuration (`src/data/tournaments-store.json`)

- **Cricket**: Men → `Main Cricket Ground` (`cricket-a`), Women → `Hostel Ground` (`cricket-b`).
- **Badminton**: 2 shared courts (`badminton-1`, `badminton-2`) for Men and Women.
- **Table Tennis**: 1 shared table (`tt-1`) for Men and Women.
- **Football**: 1 ground (`football-1`) for Men (`femaleEnabled: false`).
- **Basketball**: 1 court (`basketball-1`) for Men (`femaleEnabled: false`).
- **Tug of War**: Men → `Main Ground - Tug of War` (`tugofwar-1`), Women → `Hostel Ground - Tug of War` (`tugofwar-2`).
