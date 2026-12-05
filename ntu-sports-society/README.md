# NTU Sports Society Portal: Build Specification

> Website and dashboards for the **Sports Society, Department of Computer Science, National Textile University (NTU), Faisalabad**. An admin-configurable, multi-day tournament in six sports, **men's and women's tournaments separate**, for **31 classes**. Public site, team dashboard, admin dashboard, and a **dynamic, rule-checked schedule**.
>
> Written so an AI coding agent (Google Antigravity) can build the project phase by phase. A working reference scheduler and its generated data are included in `reference/`.

![Next.js](https://img.shields.io/badge/Next.js-App%20Router-black) ![React](https://img.shields.io/badge/React-19-61DAFB) ![TypeScript](https://img.shields.io/badge/TypeScript-strict-3178C6) ![Tailwind](https://img.shields.io/badge/Tailwind-v4-38BDF8) ![License](https://img.shields.io/badge/License-MIT-green)

## Contents

0. [How to use this bundle with Antigravity](#0-how-to-use-this-bundle-with-antigravity)
1. [Mission and fixed decisions](#1-mission-and-fixed-decisions)
2. [Tournament facts](#2-tournament-facts)
3. [Scheduling specification (core)](#3-scheduling-specification-core)
4. [Data contracts and database](#4-data-contracts-and-database)
5. [Design system and responsive rules](#5-design-system-and-responsive-rules)
6. [Page specifications](#6-page-specifications)
7. [Roles, auth and permissions](#7-roles-auth-and-permissions)
8. [Component inventory](#8-component-inventory)
9. [Repository structure and routes](#9-repository-structure-and-routes)
10. [Setup, scripts and environment](#10-setup-scripts-and-environment)
11. [Testing and quality gates](#11-testing-and-quality-gates)
12. [Build phases for the agent](#12-build-phases-for-the-agent)
13. [Content the committee must provide](#13-content-the-committee-must-provide)
14. [Assumptions and open questions](#14-assumptions-and-open-questions)
15. [Research, deployment, license](#15-research-deployment-license)

---

## 0. How to use this bundle with Antigravity

**Bundle contents**

| Path | What it is |
|---|---|
| `README.md` | This build specification |
| `AGENTS.md` | Standing rules every agent follows (Antigravity reads it from the project root) |
| `START_HERE.md` | **One prompt that builds everything**, plus a resume prompt |
| `STEPS_ROMAN_URDU.md` | Full step-by-step guide in Roman Urdu: install, commands, settings, checks, deploy |
| `PROMPTS.md` | Copy-paste prompt for every phase and for design reviews |
| `reference/scheduler/config.ts` | The 31 classes, the 6 sports, venues, durations, rest rules |
| `reference/scheduler/engine.ts` | Bracket builder, slot placer, validator, dynamic-schedule simulator |
| `reference/scheduler/run.ts` | Generates the data below and runs 300 simulated tournaments per rest policy |
| `reference/data/schedule.generated.json` | The 5-day plan: 360 matches, 62 teams, 0 rule violations |
| `reference/data/rest-policy-scenarios.json` | Simulation results for 60 / 45 / 30 / 15 / 0 minute rest |
| `reference/data/simulation-*.json` | One simulated tournament and a sample of auto-resolved matches |
| `docs/design/html/` | **The design as 10 live, resizable pages** (`index.html` lists them; fonts are included, works offline) |
| `docs/design/png/` | The same design as 14 images (desktop and phone). Read `docs/design/README.md` first |

**Steps**

1. Put `README.md`, `AGENTS.md` and `reference/` in the root of an empty folder and open it in Antigravity.
2. Use **Planning mode** so the agent writes an implementation plan you approve before code changes. Keep the review policy on "Request Review".
3. Build **one phase at a time** ([section 12](#12-build-phases-for-the-agent)).
4. First prompt to paste:

   > Read README.md, AGENTS.md and docs/design/README.md completely, then read reference/scheduler/*.ts. Open docs/design/html/index.html in the browser and look at every page at 1280 px and 390 px wide. Do not write code yet. Produce an implementation plan for **Phase 0 only**, list every dependency you intend to add, then wait for my approval.

5. After each phase ask for a **walkthrough with screenshots at 360, 768 and 1280 px**, and run the gate yourself: `pnpm lint && pnpm typecheck && pnpm test && pnpm schedule:validate && pnpm build`.

---

## 1. Mission and fixed decisions

Any student finds their team's matches in under 10 seconds, on a phone, in sunlight. The committee runs the whole tournament from an admin dashboard. **No team is ever scheduled in a way that breaks a rule**, and later rounds are scheduled automatically as results arrive.

| Area | Decision |
|---|---|
| Framework | Next.js App Router, React 19, TypeScript `strict` |
| Styling | Tailwind CSS v4 with the tokens in section 5; **light theme only**; **responsive from 360 px** |
| Package manager | pnpm; Node 20+ |
| Data, phases 1 to 5 | Typed JSON in `src/data/`, validated with Zod. Public site works with **no database** |
| Data, phase 6 | **Supabase** (Postgres, Auth, Realtime) for dashboards, live scores, dynamic scheduling |
| Scheduler | Pure TypeScript in `src/lib/scheduler/`. **Start from `reference/scheduler/`**, do not rewrite from scratch |
| Time zone | `Asia/Karachi` (UTC+5, no daylight saving); scheduler uses whole minutes from midnight |
| Tests | Vitest (unit, property), Playwright (end to end, mobile and desktop) |
| Hosting | Vercel |
| Fonts | `next/font/google`: Sora (headings), DM Sans (body) |
| Icons | Inline SVG or `lucide-react`; no emoji as icons |

**Agent rules:** never invent real data (use `[Placeholder]` and `"_sample": true`, shown with a "Sample data" tag); never hand-edit generated schedule files; a schedule failing `pnpm schedule:validate` fails the build; no dependency outside the approved plan; no gradients, no colour-only meaning.

---

## 2. Tournament facts

### 2.1 Classes (31) and teams (62)

Every class enters a **men's team** and a **women's team**: 31 x 2 = **62 teams**. Class naming: `PROGRAM semester+section`, for example `BSCS 3B`; classes with no section letter are `AI 5` and `AI 7`.

| Semester | BSCS | SE | AI | CET | Classes |
|---|---|---|---|---|---|
| 1st | A to E (5) | A, B (2) | A, B (2) | A (1) | 10 |
| 3rd | A to C (3) | A to C (3) | A to C (3) | A, B (2) | 11 |
| 5th | A, B (2) | A, B (2) | single (1) | none | 5 |
| 7th | A, B (2) | A, B (2) | single (1) | none | 5 |

### 2.2 Sports, durations and venues

| Sport | Match | Changeover | Venues (men / women) | Format |
|---|---|---|---|---|
| Cricket | **40 min** | 5 | Ground A / Ground B | Single elimination |
| Football | **30 min** | 5 | Pitch 1 / Pitch 2 | Single elimination |
| Basketball | **25 min** | 5 | Court 1 / Court 2 | Single elimination |
| Badminton | **20 min** | 5 | Courts 1 and 2, shared | Single elimination |
| Tug of War | **10 min** | 5 | One arena, shared | Single elimination |
| Table Tennis | **10 min** | 5 | Tables 1 and 2, shared | Single elimination |

Each enabled sport and gender division is a separate single-elimination bracket. Admins choose each division's class pool from the main class pool; the 31-class/360-match totals apply when all classes enter every enabled division.

### 2.3 Event days and schedule balance

The admin configures the event start date and duration; the end date is derived from them. Each day has its own opening and closing time, and every sport can have a separate operating window on each day. The schedule uses those windows and reports an error instead of placing a match outside them.

The generator balances match counts across the preliminary days as closely as the venue, bracket, and rest constraints allow. Cricket is scheduled from Day 1. **Every final is on the last event day, and no non-final match is scheduled on that day.** Published match times use 12-hour AM/PM notation and are ordered chronologically.
Each sport has its own men's and women's class selections. Admins can update match day, time, venue, or exchange a first-round team with its opponent from another unplayed match in the same sport and division.

---

## 3. Scheduling specification (core)

### 3.1 Hard rules (invalid if broken)

| # | Rule | Default |
|---|---|---|
| H1 | **No overlap:** a team is never in two matches at once, across all sports | |
| H2 | **Rest:** between two matches of the same team, `restSameSport` (winner rest between rounds) and `restCrossSport` (different sports) | 60 and **60** |
| H3 | **Venue exclusivity** with a changeover buffer | 5 min |
| H4 | **Day window** | 10:00 to 16:20 |
| H5 | **Sport window** | configured separately per sport and day |
| H6 | **Match duration** | must equal the configured duration for that sport |
| H7 | **Blackouts (optional):** prayer, lunch, Friday break, ceremony | none |
| F1 | **Winner rest:** a later-round match starts at least `restSameSport` after both feeder matches end | 60 |
| F2 | **Finals day:** all finals are on the last event day; no other matches that day | |

A **team** is one class and one gender (`bscs-3b-m`). Men's and women's teams of the same class are different teams.

### 3.2 Plan, then resolve (the dynamic schedule)

The scheduler creates the complete bracket and assigns every match a day, time, and venue before the tournament. Later-round team identities resolve through feeder results. A fixture keeps its planned slot when the actual winners can meet there; if their other fixtures or required rest make that impossible, it moves to the earliest valid slot within its round and day limits:

1. **Round 1 is concrete.** Both teams are known, so the generator places it with every rule checked. Times are published and stay fixed.
2. **The full bracket is scheduled up front.** Every round has a fixed day, time, and venue. Unresolved teams are shown as "Winner of [round] Match [number]" placeholders.
3. **Resolve on result.** When a match finishes, its winner advances. The planner preserves the reserved time when valid and otherwise shifts the fixture only as needed, while enforcing sport hours, venue availability, winner rest, and finals-day rules.
4. Admins can view men's and women's schedules separately, edit a match day, time, or venue, and exchange a first-round team with another unplayed fixture in the same sport and gender division. Every schedule change is validated before saving.
5. Every placement is written to the audit log.

If a match cannot fit, generation reports its sport, match duration, latest allowed day, and feeder completion times in AM/PM. Increase available hours, event days, or venue capacity rather than allowing a match to violate rest or finals-day rules.

Badminton and table tennis use the shared 2:00–4:00 PM window with women scheduled from 2:00–3:00 PM and men from 3:00–4:00 PM each day. These gender-specific blocks are validated independently and share the same configured courts or tables.

### 3.3 Rest policy: simulated result (decision needed)

A strong class that wins everything plays in multiple sports and must retain at least 60 minutes of rest between matches. The table below is historical reference simulation data; the current scheduler keeps the configured 60-minute rest and reports when the configured event span cannot fit the schedule rather than weakening the rest rule.

| Rest between matches in different sports | Finish by Day 5 | Avg matches pushed past Day 5 | Later rounds on planned day | Median shift vs plan |
|---|---|---|---|---|
| **60 min (current rule)** | **9%** | 4.0 | 45% | 20 h |
| 45 min | 87% | 0.2 | 70% | 150 min |
| 30 min | **100%** | 0 | 88% | 60 min |
| 15 min | 100% | 0 | 95% | 25 min |
| 0 (no overlap only) | 100% | 0 | 98% | 10 min |

Every policy produced **0 rule violations** after replay. `restSameSport` and `restCrossSport` remain configurable tournament settings with a 60-minute default.

### 3.4 Capacity and feasibility

- Venue minutes are not enough: a knockout also needs the **chain** (winner rests before the next round) and the **team limit** (a team can play at most `floor((W + R) / (D + R))` matches a day).
- `checkFeasibility()` must report, before generating: matches per venue-day, the longest chain per bracket, and the worst-case team load, and warn when a plan needs a reserve day.
- Venue capacity per venue-day at 10:00 to 16:20: cricket 8, football 11, basketball 12, badminton 15, tug of war 25, table tennis 25 matches.

### 3.5 Reference implementation (start here)

`reference/scheduler/engine.ts` provides the original bracket, slot, and validation foundation. The operational scheduler additionally supports per-day/per-sport windows, balanced day placement, a finals-only last day, and validated admin edits:

| Function | Purpose |
|---|---|
| `buildBracket(sport, gender, teamIds, rng)` | Seeded draw, single elimination with byes, feeder links |
| `Schedule.placeAll()` | Places Round 1 concretely and plans later rounds |
| `Schedule.findSlot(match, notBefore)` | Earliest valid slot (rest, venue, window, round gate) |
| `Schedule.validate()` | Returns `H1`, `H2`, `H3`, `H4`, `F1` violations; `[]` means valid |
| `simulateLive(plan, seed)` | Replays a tournament with random winners using plan-then-resolve |

**Port it into `src/lib/scheduler/`, add types and Zod validation, read data from `src/data/*.json`, and keep the behaviour.** Do not change the algorithm without approval.

### 3.6 Required API and golden tests

```ts
export function checkFeasibility(cfg, sports, entries): FeasibilityReport;
export function generatePlan(cfg, sports, entries, opts?: { seed?: number }): Match[];
export function validateSchedule(matches: Match[], cfg): Violation[];          // [] means valid
export function resolveMatch(schedule, matchId): Placement | null;             // dynamic placement
export type Violation = { rule: "H1"|"H2"|"H3"|"H4"|"H5"|"H6"|"H7"|"F1"|"F2"; matchIds: string[]; message: string };
```

| ID | Test | Expected |
|---|---|---|
| G1 | Team played 10:00 to 10:40; candidate start 11:39 / 11:40 | invalid / valid |
| G2 | Same team in overlapping matches in two sports | H1 |
| G3 | Legacy checked-in 2026 plan | 360 matches, 62 teams; reports finals-day violations and must be regenerated before use |
| G4 | Cricket: men's rounds on Day 1 to 4, final Day 5; women's the same; men and women never share a cricket ground | holds |
| G5 | Every sport's match length equals the table in 2.2 | holds |
| G6 | Replay of the legacy checked-in plan | explicitly reports unresolved fixtures rather than placing preliminaries on finals day |
| G7 | Changing `restCrossSport` to 30 | all 300 simulations finish by Day 5 |
| G8 | Property test: random team counts (2 to 40) | plan validates, or `checkFeasibility` reported the problem |
| G9 | Full in-memory replay across every sport and gender | assigned heads/umpires are authorized; every fixture completes by finals day with no rule violations |

---

## 4. Data contracts and database

Types in `src/lib/types.ts`, Zod schemas in `src/lib/schemas.ts`, loaders in `src/lib/data.ts` (throw on invalid data).

```ts
type Gender = "male" | "female";
interface SchoolClass { id: string; program: "BSCS"|"SE"|"AI"|"CET"; semester: 1|3|5|7; section: string; name: string }
interface Team { id: string; classId: string; gender: Gender; name: string }              // "bscs-3b-m"
interface Venue { id: string; name: string }
interface Sport { id: string; name: string; minutes: number; buffer: number;
  venues: Record<Gender, Venue[]>; startDay: [number, number, number, number, number];   // earliest day per round
  enabled: Record<Gender, boolean> }
interface Match {
  id: string; sportId: string; gender: Gender; round: number; rounds: number; roundName: string; index: number;
  feeders: [Feed, Feed]; home: string | null; away: string | null;                        // null until known
  venueId: string; day: number; start: number; end: number;                               // minutes from midnight
  provisional: boolean; status: "scheduled"|"live"|"finished"|"postponed";
  score?: { home: number; away: number; note?: string }; winner: string | null }
type Feed = { team: string } | { match: string };
interface Squad { teamId: string; sportId: string; captain: string; viceCaptain?: string; manager?: string;
  players: { name: string; rollNo: string; position?: string }[]; _sample?: boolean }
interface ChampionRecord { year: number; sportId: string; gender: Gender; championClassId: string; runnerUpClassId?: string; _sample?: boolean }
interface Announcement { id: string; title: string; date: string; summary: string }
interface CommitteeMember { name: string; role: string; photo?: string }
interface Settings { dayStart: string; dayEnd: string; days: number; reserveDays: number;
  restSameSport: number; restCrossSport: number; blackouts: { day?: number; start: string; end: string; label: string }[] }
```

Standings, brackets, "most titles" are **derived**, never stored.

**Phase 6 database (Supabase):** tables `profiles` (id, role, team_ids), `classes`, `teams`, `sports`, `venues`, `settings`, `matches`, `squads`, `players`, `announcements`, `placements_log` (match, from, to, reason, at), `audit_log`. **Row-level security:** public can read published `matches`, `squads` (names only), `announcements`, `champions`; `team_rep` can edit only their own team's `squads`; `scorer` can update `score` and `status`; `admin` can write everything except `profiles.role`; `superadmin` manages roles. Writes to `matches` go through a server action that runs `validateSchedule()` first.

---

## 5. Design system and responsive rules

Light theme, one brand colour (deep green), one soft colour per sport, rest rule made visible with amber chips, every badge shows the sport name as text.

### 5.1 Tokens

| Token | Hex | Use |
|---|---|---|
| `bg` / `surface` / `surface-alt` / `line` | `#F7F9F6` / `#FFFFFF` / `#F1F5F2` / `#DDE7E1` | Page, cards, table headers, borders |
| `ink` / `muted` | `#0F2A24` / `#53675F` | Text |
| `primary` / `primary-soft` | `#0B7A5E` / `#E2F3EC` | Buttons, links, active nav, soft sections |
| `rest` | `#FFF6E3` on `#6B4600` | Rest chips and notes |
| `sample` | `#FDE9C0` on `#6B4600` | "Sample data", "Up next" |
| `gold` | `#F2A93B` (text `#3D2800`) | Champion medal |
| cricket | `#0B6A52` on `#E2F3EC` | |
| football | `#1D5FD1` on `#E4EDFC` | |
| basketball | `#A64B0B` on `#FCEBDD` | |
| badminton | `#6D3FC4` on `#EEE8FA` | |
| tug of war | `#B4235A` on `#FBE6EE` | |
| table tennis | `#00708A` on `#E0F4F9` | |

All text pairs meet WCAG AA (4.5:1+). Type: Sora 600 to 800 headings, DM Sans body; fluid sizes with `clamp()` (h1 `clamp(30px, 5vw, 48px)`). Cards 16 px radius, 1 px `line` border; buttons 12 px radius, 44 px minimum height; 8 px spacing grid; content max width 1200 px.

```css
/* src/styles/globals.css */
@import "tailwindcss";
@theme {
  --color-bg:#F7F9F6; --color-surface:#FFFFFF; --color-surface-alt:#F1F5F2; --color-line:#DDE7E1;
  --color-ink:#0F2A24; --color-muted:#53675F; --color-primary:#0B7A5E; --color-primary-soft:#E2F3EC;
  --color-rest-bg:#FFF6E3; --color-rest-ink:#6B4600; --color-sample-bg:#FDE9C0; --color-gold:#F2A93B;
  --color-cricket:#0B6A52;     --color-cricket-soft:#E2F3EC;
  --color-football:#1D5FD1;    --color-football-soft:#E4EDFC;
  --color-basketball:#A64B0B;  --color-basketball-soft:#FCEBDD;
  --color-badminton:#6D3FC4;   --color-badminton-soft:#EEE8FA;
  --color-tugofwar:#B4235A;    --color-tugofwar-soft:#FBE6EE;
  --color-tabletennis:#00708A; --color-tabletennis-soft:#E0F4F9;
  --font-display: var(--font-sora), system-ui, sans-serif;
  --font-sans: var(--font-dm-sans), system-ui, sans-serif;
}
```

### 5.2 Responsive rules (mobile first, minimum 360 px)

| Breakpoint | Behaviour |
|---|---|
| **Below 720 px** | Page padding 16 px. Header nav becomes a horizontally scrolling row under the logo. **Tables become stacked cards**: each cell shows its column name (`data-label` attribute), header row hidden. Buttons full width where they stand alone |
| **Below 860 px** | Two-column layouts stack. **Dashboard sidebar becomes a horizontally scrolling tab bar** at the top |
| **860 px and up** | Two-column layouts; dashboard sidebar 232 px |
| **1200 px and up** | Content capped at 1200 px |

Always: no horizontal page scroll (only the **bracket** and genuinely wide data may scroll inside their own container, with a "swipe" hint); tap targets 44 px; filter chips scroll sideways instead of wrapping into many rows; day tabs, gender toggle and sport chips are sticky under the header on the schedule page; real `<button>`, `<a>`, `<label>`, `<select>`; visible focus ring; `prefers-reduced-motion` respected. Verify at **360, 390, 768, 1024, 1280, 1440 px**.

---

## 6. Page specifications

Each board is included as an image in `docs/design/png/` and as a live page in `docs/design/html/` (same base name: `home.png` and `home.html`). The mobile images show the same pages at 390 px.

| Board | File | Route |
|---|---|---|
| Home (+ mobile) | `home.png`, `home-mobile.png` | `/` |
| Schedule (+ mobile) | `schedule.png`, `schedule-mobile.png` | `/schedule` |
| Squads | `squads.png` | `/squads` |
| Results and bracket | `results.png` | `/results` |
| Champions | `champions.png` | `/champions` |
| About and contact | `about.png` | `/about`, `/contact` |
| Team dashboard (+ mobile) | `team.png`, `team-mobile.png` | `/dashboard` |
| Admin overview (+ mobile) | `admin.png`, `admin-mobile.png` | `/admin` |
| Admin schedule manager | `admin-schedule.png` | `/admin/schedule` |
| Admin rules and settings | `admin-settings.png` | `/admin/settings` |

**Shared header:** logo tile "NTU", "Sports Society", nav (Home, About, Squads, Schedule, Results, Champions, Contact), active link green and bold, **Sign in** button (becomes "Dashboard" when signed in). **Shared footer:** society line and contact placeholders. A global **Men / Women** toggle persists in the URL (`?g=male|female`).

### Public pages

- **Home:** hero ("Every class plays. Every match is fair.", 5-day line, two buttons) with **Up-next card** (sport, gender tag, teams, venue, time, rest note computed from data); **tournament at a glance** table (sport x Day 1 to 5, counts and round codes); six sport cards (name, match length); **Day 1 matches** table; **Defending champions** (Men / Women chips); announcements beside gallery tiles; about strip; footer.
- **Schedule:** show only administrator-generated fixtures while a tournament is live; otherwise show "Coming soon" with no day tabs or filters. Day tabs match the configured tournament duration; the admin selects the start date, number of days, and daily start/end times, with independent per-day operating hours for each sport. All finals are on the final configured day, with no other matches that day. Agenda filters include Men / Women, class, and sport. Later rounds may show unresolved feeder teams.
- **Squads:** sport chips, Men / Women, class chips; squad card (captain, vice-captain, manager, roster table); aside with next match and rest note, the team's other sports, browse-by-class.
- **Results:** sport chips, Men / Women; **Live banner**; **Bracket** (Round of 16, Quarter-finals, Semi-finals, Final; winner bold green, loser muted; swipe on phones); latest results table.
- **Champions:** defending champions for Men and Women (six sport cards each); past winners tables per gender; **Most titles** leaderboard (computed); records and awards.
- **About and contact:** mission, four pillars (five days six sports; men and women separately; all 31 classes; fair clash-free play), committee cards, FAQ (`<details>`), contact card and message form.

### Dashboards (sign-in required)

- **Team dashboard** (team rep): team switcher and Men / Women; **Next match** card (add to calendar, directions); **My day** timeline with amber rest chips between matches; **My tournament path** table (sport, round 1 match, "If you win" planned day, status; bye shown); alerts; squad completeness bar with "Edit squads".
- **Admin overview:** KPI tiles (matches today, live now, awaiting score, rule violations, teams); **Live control** (score steppers with 44 px buttons, "Finish match"); **Dynamic scheduling log** (planned vs placed, reason); **Rest between matches** card (policy table from section 3.3, "Current" marker); quick actions (announcement, squad, postpone, export, reserve Day 6); buttons **Validate schedule** and **Resolve next round**.
- **Admin schedule manager:** validation banner; day tabs; Both / Men / Women; table (ID, time, sport, team, match, venue, status, Edit, Move) with every change re-validated; **Regenerate draft**, **Publish changes**.
- **Admin rules and settings:** sports table (length, changeover, venues, format); tournament rules (window, days, reserve day, rest rules, changeover, teams); **Tournaments enabled** matrix (sport x Men / Women checkboxes). Tournament controls include the start date, duration, daily time window, and live/published status.

**States for every data view:** empty, loading (skeleton), error (retry), sample data (visible tag), offline-friendly (last known schedule).

---

## 7. Roles, auth and permissions

| Role | Can do |
|---|---|
| Visitor | Read all public pages |
| `team_rep` | Sign in; see own team dashboard; edit own team's squads; get alerts |
| `head` | View squads and officials for the assigned sport; officiate and score every match in that sport |
| `scorer` | Enter scores and status for matches assigned to their umpire account |
| `admin` (committee) | Manage sports heads and officials; generate, validate, move, publish schedule; bulk-assign one umpire to selected fixtures; announcements; settings; squads of any team |
| `superadmin` | Manage users and roles |

Sports heads are created by an administrator with a sport, designation, photo, phone number, and contact email. The system generates separate portal credentials; heads sign in to the official console and can officiate only matches in their assigned sport. An administrator may assign additional sport-compatible umpires to one or multiple scheduled fixtures. Fixture details and umpire assignments lock when a match starts; authorized officials may continue scoring, but cannot reset or return the match to scheduled status. Class representatives submit captain and vice-captain phone numbers with each squad. Auth: Supabase Auth (email magic link), optionally restricted to an email-domain allowlist `ALLOWED_EMAIL_DOMAINS`. Every admin write is logged in `audit_log`. Never expose the service-role key to the browser.

---

## 8. Component inventory

| Group | Components |
|---|---|
| Layout | `SiteHeader`, `SiteFooter`, `DashShell` (sidebar becomes tab bar), `PageSection` |
| Primitives | `SportBadge`, `GenderTag`, `SampleTag`, `NoteCallout`, `StatusPill`, `Chip`, `ChipRow` (scrolls), `Button`, `ResponsiveTable` (cards below 720 px) |
| Schedule | `DayTabs`, `GenderToggle`, `ClassPicker`, `SportChips`, `AgendaTable`, `RestGap`, `ScheduleCheck`, `GlanceTable`, `FinalsDay` |
| Teams | `SquadCard`, `RosterTable`, `MyDay`, `PathTable`, `NextMatchCard` |
| Results | `Bracket`, `BracketColumn`, `BracketMatch`, `LiveBanner`, `ScoreStepper` |
| Champions | `ChampionCard`, `WinnersTable`, `MostTitles`, `RecordCard` |
| Admin | `KpiTile`, `LiveControl`, `DynamicLog`, `RestPolicyCard`, `ScheduleManager`, `SettingsForm`, `EnabledMatrix` |
| Society | `AnnouncementList`, `GalleryGrid`, `CommitteeCard`, `FaqList`, `ContactCard`, `ContactForm` |

Dev-only `/styleguide` route renders every component, each at mobile and desktop width. Components in `ui/` never fetch data.

---

## 9. Repository structure and routes

```
ntu-sports-society/
├─ AGENTS.md  README.md
├─ reference/                       # provided: scheduler + generated data (read-only reference)
├─ docs/design/                     # exported design images
├─ src/
│  ├─ app/
│  │  ├─ (public)/ page.tsx  about/  committee/  contact/  champions/  results/  gallery/
│  │  │            schedule/page.tsx  squads/page.tsx  squads/[team]/page.tsx  sports/[sport]/page.tsx
│  │  ├─ dashboard/                 # team rep
│  │  ├─ admin/  schedule/  live/  squads/  announcements/  settings/  users/
│  │  ├─ api/ics/[team]/route.ts  api/schedule/resolve/route.ts
│  │  ├─ styleguide/  sitemap.ts  robots.ts  layout.tsx
│  ├─ components/{ui,layout,schedule,teams,results,champions,admin}/
│  ├─ lib/scheduler/{constraints,bracket,feasibility,plan,resolve,validate,simulate}.ts + tests
│  ├─ lib/{types,schemas,data,standings,champions,time,ics}.ts   lib/supabase/
│  ├─ data/{classes,sports,venues,settings,committee,announcements,gallery,champions}.json
│  │        squads/<sport>/<team>.json  schedule.generated.json
│  └─ styles/globals.css
├─ scripts/{generate-schedule,validate-schedule,simulate,check-content}.ts
├─ tests/e2e/*.spec.ts   supabase/migrations/   .github/workflows/ci.yml
```

| Route | Page | Access |
|---|---|---|
| `/` `/about` `/committee` `/contact` `/champions` `/gallery` | Society pages | Public |
| `/schedule` `/squads` `/results` `/sports/[sport]` | Tournament pages (`?g=male&day=1&sport=football&team=...`) | Public |
| `/api/ics/[team]` | Calendar file | Public |
| `/dashboard` | Team dashboard | `team_rep` |
| `/head` | Sport-specific squads and officials dashboard | `head` |
| `/admin` `/admin/schedule` `/admin/live` `/admin/squads` `/admin/announcements` `/admin/settings` `/admin/users` | Admin | `admin`, `scorer` (live only), `superadmin` (users) |

---

## 10. Setup, scripts and environment

```bash
pnpm create next-app@latest ntu-sports-society --ts --tailwind --eslint --app --src-dir --use-pnpm
cd ntu-sports-society
pnpm add zod
pnpm add -D vitest tsx @playwright/test prettier husky lint-staged
pnpm dev                     # http://localhost:3000
```

Development and production use separate Next.js output directories (`.next-dev` and `.next-production`) so running a production build does not overwrite a running development server's webpack chunks.

| Script | Purpose |
|---|---|
| `pnpm schedule:generate` | Read `src/data/*`, write `schedule.generated.json` (seeded, deterministic) |
| `pnpm schedule:validate` | Check H1 to H6 and F1; non-zero exit on any violation; runs inside `pnpm build` |
| `pnpm schedule:simulate` | Replay N random tournaments (default 300) and print the table in section 3.3 |
| `pnpm check:content` | List `[placeholders]` and `_sample` records; `--strict` fails (before launch) |
| `pnpm test` / `pnpm test:e2e` / `pnpm lint` / `pnpm typecheck` | Quality checks |

Reference scripts: `cd reference && npm i -D tsx typescript && npx tsx scheduler/run.ts` (set `CROSS_REST=30` to try another policy).

Environment (phase 6 only): `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY` (server only), `ALLOWED_EMAIL_DOMAINS`, `ADMIN_EMAILS`.

For production admin photo uploads, set `NEXT_PUBLIC_SUPABASE_URL` and the server-only `SUPABASE_SERVICE_ROLE_KEY`, then apply `supabase/migrations/003_sports_society_media.sql`. The migration creates a public-read `sports-society-media` bucket; uploaded files are written by the server using the service-role key. `SUPABASE_STORAGE_BUCKET` can override the bucket name. Local development without these storage credentials saves images under `public/uploads`; production intentionally refuses that non-durable fallback.

---

## 11. Testing and quality gates

Gate for every phase: `pnpm lint && pnpm typecheck && pnpm test && pnpm schedule:validate && pnpm build`.

- **Unit and property:** scheduler (G1 to G8), standings, champion derivation, time helpers, ICS output.
- **End to end (Playwright):** run each at **390 px (mobile)** and **1280 px (desktop)**: home loads; Men / Women toggle changes the schedule; day tabs; class select shows the team's day with rest gaps; squads page; bracket scrolls inside its container; `.ics` downloads; keyboard-only navigation; sign-in redirects; admin score entry updates the bracket and resolves the next match; moving a match that breaks a rule is rejected.
- **Responsive:** no horizontal page scroll at 360 px on any route; tables render as cards below 720 px.
- **Accessibility:** axe on every route has no serious or critical issues; contrast AA.
- **Performance:** Lighthouse mobile 90+ (Performance, Accessibility, Best Practices, SEO) for `/`, `/schedule`, `/champions`.
- **CI:** the gate on every pull request.

---

## 12. Build phases for the agent

Each phase: do the tasks, run the gate, stop, report with screenshots. Prompt: "Execute Phase N of README section 12."

| Phase | Tasks | Done when |
|---|---|---|
| **0 Foundation** | Scaffold, ESLint, Prettier, Husky, Vitest, Playwright, CI; tokens in `globals.css`; fonts; `SiteHeader` (scrolling nav), `SiteFooter`, root layout | Blank layout is correct at 360, 768, 1280 px |
| **1 Data** | Types, Zod schemas, loaders, seed JSON from `reference/` (31 classes, 62 teams, 6 sports, venues, settings), placeholder squads and content, `check-content` | Invalid JSON fails the build with a readable message |
| **2 Scheduler** | Port `reference/scheduler` to `src/lib/scheduler/`, add `checkFeasibility`, `resolveMatch`, scripts, tests G1 to G8 | `schedule:generate` then `schedule:validate` exits 0; G6 and G7 pass |
| **3 UI kit** | All primitives, `ResponsiveTable`, `ChipRow`, `DashShell`, `/styleguide` at both widths | Every component and state shown; axe clean |
| **4 Society pages** | Home, About, Committee, Contact, Champions | Match the design boards at desktop and mobile |
| **5 Tournament pages** | Schedule (day tabs, gender, class, finals day), Squads, Results with bracket, `sports/[sport]`, `.ics`, URL-synced filters | Choosing a team shows its day with correct rest gaps; e2e at 390 and 1280 px pass |
| **6 Auth and dashboards** | Supabase schema and RLS (section 4), auth, roles, team dashboard, admin overview, schedule manager, settings, live control, dynamic resolve, audit log, realtime | A scorer enters a result and the next round is placed automatically, validated, with both teams notified |
| **7 Polish** | Metadata, sitemap, Open Graph, gallery, empty and error states, performance and accessibility pass | Lighthouse and axe targets met |
| **8 Launch** | Real content, real draw, `check:content --strict`, deploy to Vercel, dry run on phones | Committee runs a rehearsal day without a developer |

---

## 13. Content the committee must provide

- Confirmation of the class list, which classes enter which sports, and whether women's teams enter every sport
- Number of grounds, courts and tables per sport, and which are used by women
- The rest policy decision (section 3.3), prayer and Friday break times, the 5 tournament dates
- Squads (captain, vice-captain, manager, players, roll numbers, positions) per team and sport
- Society story, mission, committee names, roles and contacts
- Previous champions and runners-up by year, sport and gender; records and awards
- Photos with permission, announcements, social links, email, address; university email domain for sign-in

---

## 14. Assumptions and open questions

**Decide first (they change the schedule):**

1. **Rest rule.** Kept at 60 minutes between any two matches of a team, as you specified. Simulation (section 3.3) shows it needs a reserve Day 6 in about 90% of tournaments. Do you prefer 60 and a reserve day, or 30 to 45 minutes between different sports?
2. **2:00 PM to 4:40 PM window** from the earlier brief conflicts with the 4:20 PM day end. Assumed day is 10:00 to 16:20; per-sport windows are off by default.
3. **Venues.** Cricket, football, basketball and tug of war have separate male and female facilities; badminton courts and table-tennis tables are shared across genders. The scheduler treats identical venue IDs as shared capacity.

**Other assumptions:** "SE" and "BSSE" are the same program; "AI 5th" and "AI 7th" have one section each and no CET in the 5th and 7th semesters; every class enters every sport in both genders; each sport is a 31-team single-elimination bracket with one bye; draw is random (seeded) and replaced by the real draw; badminton, tug of war and table tennis are one class-vs-class tie per match; day names are Day 1 to 5 until dates are set; prayer and Friday breaks are configured as blackouts (H6); champions, squads, scores and alerts in the design are **sample data**.

---

## 15. Research, deployment, license

**Patterns borrowed:** [MatchMaster](https://github.com/Astrasv/MatchMaster) (scheduler module apart from UI), [Olympole](https://github.com/mohaneddz/Olympole) (Next.js + Supabase with protected admin routes), [LacrosseBoss](https://github.com/LewS/LacrosseBoss) (draft then confirm fixtures), [techfourgood](https://github.com/TimsTittus/techfourgood) (standings derived from results), [Goal template](https://wrapmarket.com/item/goal-next-js-football-tournament-sports-streaming-template-WFR08K8X0) (static content-driven pages), [Kick Summit app](https://dev.classmethod.jp/en/articles/kick-summit-app/) ("when is my next match" first; permissioned score entry), [SOCS-style school sites](https://home.scotch.wa.edu.au/iltblog/2018/11/26/sports-fixtures-management-with-socs-sports/) and [West Island School](https://sportshandbook.wis.edu.hk/competitive-sports/sports-website-and-faqs) (filters, calendar subscription), [Playwaze at Edinburgh](https://www.eusu.ed.ac.uk/pageassets/intramural/createateam/Using-Playwaze-guide.pdf) (captains enter results), [Aston Cup](https://www.astonsu.com/activities/astoncup) (pick a sport, one fixtures table per sport), [rest-difference research](https://doi.org/10.1007/s11750-022-00637-1) and [round-robin scheduling overview](https://cactusware.com/blog/round-robin-scheduling-algorithms) (fair rest, constraint solvers as the upgrade path).

**Deploy:** push to GitHub, import in Vercel (Next.js preset), each merge to `main` deploys, each pull request gets a preview URL. **Contributing:** branch `feat/<name>`; small commits; run the gate before a pull request; re-run `pnpm schedule:generate` whenever classes, sports or settings change; another committee member reviews every pull request. **License:** MIT.
